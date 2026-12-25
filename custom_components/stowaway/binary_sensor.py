"""Binary sensors: the app is busy, and a newer version is waiting to be installed."""
from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .coordinator import StowawayConfigEntry
from .entity import StowawayAppEntity, add_per_app, gpu_types

PARALLEL_UPDATES = 0


async def async_setup_entry(hass: HomeAssistant, entry: StowawayConfigEntry,
                            async_add_entities: AddEntitiesCallback) -> None:
    add_per_app(entry, async_add_entities,
                lambda name, item: {"busy": Busy, "update_available": UpdateAvailable}
                if item.get("controlled") else {})


class Busy(StowawayAppEntity, BinarySensorEntity):
    """The app or a companion uses more CPU, network or GPU than its limits in Stowaway, so
    Stowaway won't put it to sleep: a transcode, a download, a library scan."""

    @property
    def is_on(self) -> bool | None:
        item = self.item
        return bool(item.get("busy")) and item.get("state") == "running" if item else None

    @property
    def extra_state_attributes(self) -> dict:
        item = self.item or {}
        limits = item.get("limits") or {}
        out = {"busy_companion": item.get("busy_by"), "cpu_limit": limits.get("cpu"),
               "network_limit_kbs": limits.get("network_kbs"),
               "gpu_limit": limits.get("gpu") if gpu_types(item) else None}
        return {k: v for k, v in out.items() if v is not None}


class UpdateAvailable(StowawayAppEntity, BinarySensorEntity):
    """A newer image was found. (The update entity can install it; this one is for automations.)"""

    _attr_device_class = BinarySensorDeviceClass.UPDATE

    @property
    def is_on(self) -> bool | None:
        item = self.item
        return bool(item.get("update_available")) if item else None
