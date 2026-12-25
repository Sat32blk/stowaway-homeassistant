"""Update: shows that a newer version of an app is out, and installs it through Stowaway."""
from __future__ import annotations

import asyncio
import time
from typing import Any

from homeassistant.components.update import UpdateEntity, UpdateEntityFeature
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .api import CannotConnect, StowawayError
from .coordinator import StowawayConfigEntry
from .entity import StowawayAppEntity, add_per_app

PARALLEL_UPDATES = 0            # Stowaway does them one at a time by itself
FOLLOW_EVERY = 2                # seconds between looks at a running install
FOLLOW_FOR = 3600               # stop following after this long; Stowaway carries on
UNREACHABLE_FOR = 120           # Stowaway may miss a few calls while the server is busy


async def async_setup_entry(hass: HomeAssistant, entry: StowawayConfigEntry,
                            async_add_entities: AddEntitiesCallback) -> None:
    def wanted(name: str, item: dict):
        # Stowaway before 1.9 can't be asked to update an app. "Not supported": pinned images,
        # images built on the server, and apps another system updates (TrueNAS).
        return {"update": AppUpdate} if (item.get("version") or {}).get("supported") else {}

    add_per_app(entry, async_add_entities, wanted)


class AppUpdate(StowawayAppEntity, UpdateEntity):
    """Versions are the start of the image's digest: images have no numbers that can be compared."""

    _attr_supported_features = UpdateEntityFeature.INSTALL | UpdateEntityFeature.PROGRESS

    @property
    def _version(self) -> dict:
        return (self.item or {}).get("version") or {}

    @property
    def title(self) -> str:
        return self.app_name

    @property
    def installed_version(self) -> str | None:
        v = self._version
        digest, label = v.get("installed"), v.get("installed_label")
        if digest and label:
            return f"{label} ({digest})"
        return digest or ("Current version" if v.get("available") else None)

    @property
    def latest_version(self) -> str | None:
        v = self._version
        return (v.get("latest") or "New version") if v.get("available") else self.installed_version

    def version_is_newer(self, latest_version: str, installed_version: str) -> bool:
        return latest_version != installed_version      # digests have no order

    @property
    def auto_update(self) -> bool:
        return bool(self._version.get("auto"))

    @property
    def in_progress(self) -> bool:
        return bool(self._version.get("installing"))

    @property
    def update_percentage(self) -> float | None:
        v = self._version
        return v.get("percent") if v.get("installing") else None

    @property
    def release_summary(self) -> str | None:
        v, item = self._version, self.item or {}
        if v.get("available"):
            if item.get("state") != "running":
                return "It's asleep. It's started to check that the new version works, then put back to sleep."
            if item.get("busy") or item.get("in_use") or item.get("used_lately"):
                return "It's in use right now, and installing restarts it."
            return "Installing restarts it."
        if v.get("failed_before"):
            return "A newer version is out, but it didn't work here, so the previous one was put back."
        return None

    @property
    def extra_state_attributes(self) -> dict:
        v = self._version
        out = {"image": v.get("image"), "phase": v.get("phase"), "failed_before": v.get("failed_before") or None,
               "last_result": v.get("last_result"), "last_message": v.get("last_message")}
        return {k: val for k, val in out.items() if val is not None}

    async def async_install(self, version: str | None, backup: bool, **kwargs: Any) -> None:
        """Start the install and follow it to the end, so whoever asked hears if it failed."""
        client = self.coordinator.client
        try:
            item = await client.update(self.app_name)
        except StowawayError as err:
            raise HomeAssistantError(str(err)) from err
        self.coordinator.apply(item)
        began = answered = time.monotonic()
        while item["version"]["installing"]:
            await asyncio.sleep(FOLLOW_EVERY)
            now = time.monotonic()
            if now - began > FOLLOW_FOR:
                return
            try:
                item = await client.app(self.app_name)
            except CannotConnect as err:
                if now - answered > UNREACHABLE_FOR:
                    raise HomeAssistantError(f"Lost contact with Stowaway while it was updating {self.app_name}") from err
                continue
            except StowawayError as err:
                raise HomeAssistantError(str(err)) from err
            answered = now
            self.coordinator.apply(item)
        done = item["version"]
        if done.get("last_result") not in ("updated", "ok"):
            raise HomeAssistantError(f"{self.app_name} wasn't updated. {done.get('last_message') or ''}".strip())
