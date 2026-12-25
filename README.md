<p align="center"><img src="custom_components/stowaway/brand/icon.png" width="112" alt="Stowaway icon"></p>

# Stowaway for Home Assistant

[![Validate](https://github.com/Sat32blk/Stowaway-homeassistant/actions/workflows/validate.yml/badge.svg)](https://github.com/Sat32blk/Stowaway-homeassistant/actions/workflows/validate.yml)
[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/sat32blk)

See and control the apps that [Stowaway](https://github.com/Sat32blk/Stowaway) puts to sleep and wakes on demand, and the containers it restarts on a schedule.

![The Stowaway card](docs/card.png)

## What you get

Each app gets the same things you see for it in Stowaway's app list.

For each app Stowaway puts to sleep:

| Entity | What it does |
|---|---|
| `switch.<app>_awake` | On while the app is awake. Turn off to put it to sleep now, on to wake it. |
| `select.<app>_keep_awake` | Off, 30 minutes, 1, 2, 4, 8 or 24 hours, or Until released. Picking a time wakes the app if it's asleep; Off lets it sleep when idle again. |
| `sensor.<app>_status` | Awake, Asleep, Starting, Going to sleep, Updating, Maintenance or Failed to start. The `label` attribute is the dashboard label, e.g. *Sleeping in 8 min*. |
| `sensor.<app>_sleep_mode` | How it's put to sleep, e.g. *Sleeps after 15 min* or *Sleeps only when told*. Attributes: awake while busy, awake hours, kept awake until, won't wake when opened, restart schedule. |
| `sensor.<app>_cpu` | CPU use in % (0 while asleep). |
| `sensor.<app>_memory` | Memory use in MB (0 while asleep). |
| `sensor.<app>_intel_gpu`, `_nvidia_gpu`, `_amd_gpu` | How busy it keeps the GPU, in % (0 while asleep). Only for apps with a GPU, their own or a companion's. |
| `binary_sensor.<app>_busy` | On while its CPU, network or GPU use (or a companion's) is above its limits in Stowaway: a transcode, a download, a library scan. The limits are attributes. |
| `update.<app>_update` | Shows when a newer version is out, and installs it. See [Updating apps](#updating-apps). |
| `sensor.<app>_last_woken_by` | What last opened or woke it: a device on your network, Home Assistant, an API token, its awake hours, or Stowaway's Wake / Keep awake. Attributes include when, the device and its IP address. |
| `binary_sensor.<app>_update_ready` | On while a newer version is waiting. Handy in automations. |

Containers that Stowaway only restarts on a schedule get the status, sleep mode (*Not managed · restarts …*), CPU, memory and GPU sensors and the update entity.

**Reading the numbers:**
- 100% CPU is one full core, so an app using several cores can go over 100%.
- The CPU and memory sensors are for the app's own container. Apps with companions, like Tdarr with its nodes, have the total in the `with_companions` attribute. The GPU sensors show the busiest of the app and its companions.
- NVIDIA reports how busy the whole card is. When several containers use it at the same time, the sensor has the attribute `shared: true`.
- Stowaway measures about once a minute while nobody has its own page open.

Stowaway itself gets `sensor.stowaway_apps_asleep` and `sensor.stowaway_memory_freed`.

**Apps added to or removed from Stowaway** show up in Home Assistant (or disappear from it) within 15 seconds, with no need to remove and re-add the integration. If an app was removed while Home Assistant was off, it's tidied up on the next start; you can also delete a leftover app device yourself from its device page.

Actions (on an app's `awake` switch):
- `stowaway.keep_awake` with `minutes`, or `forever: true`
- `stowaway.release` ends a keep-awake
- `stowaway.sleep` with `block: true` to also stop visitors from waking it
- `stowaway.allow_wake` lets visitors wake it again, without waking it now

## Dashboard card

The integration brings its own card; there's nothing to download or add as a resource. On a dashboard, choose **Edit → Add card** and search for **Stowaway**. (If it isn't in the list right after installing or updating, reload the page.)

- Every app with its status and, while it's awake, its CPU, GPU and memory use. Click a number for its history.
- Click an app's name to open it. If it's asleep, that wakes it.
- The switch wakes an app or puts it to sleep.
- **Update** appears when a newer version is out, and shows the progress while it installs.
- If an app is in use, putting it to sleep or updating it asks first.

| Option | Default | |
|---|---|---|
| `title` | `Stowaway` | Empty for no title |
| `devices` | every app | Show only these apps (pick them in the card's editor) |
| `hide_asleep` | `false` | Leave out sleeping apps, unless an update is waiting |
| `warn_above` | `80` | Mark CPU and GPU use from this percentage |

```yaml
type: custom:stowaway-card
title: Awake now
hide_asleep: true
```

## Updating apps

Install a new version from the card, from **Settings → Updates**, or with the `update.install` action. Stowaway does the work, one app at a time:

- The new version downloads while the app keeps running; it's only down for the swap.
- An app that's asleep is started to check that the new version works, then put back to sleep.
- If the new version doesn't work, the previous one is put back and Home Assistant shows why. That version isn't offered again.

Versions look like `a1b2c3d4e5f6`, the start of the image's digest, because container images have no version numbers that can be compared. If the installed image says which version it is, that's shown too.

There's no update entity for pinned images, images built on your server, and TrueNAS apps, because Stowaway can't update those. **Needs Stowaway 1.9 or newer.** With older versions, *Update ready* still tells you about updates.

### Upgrading from 1.0

Version 1.1 changes the entities to match Stowaway's app list. These were removed: the *Don't wake* switch, the *Restart now* and *Keep awake 1 hour* buttons, and the *Sleeps at*, *Next restart* and *Maintenance running* sensors. Automations or dashboard cards using them need updating:

| Was | Now |
|---|---|
| `switch.<app>_don_t_wake` on | `stowaway.sleep` with `block: true` |
| `switch.<app>_don_t_wake` off | `stowaway.allow_wake` (or turn the awake switch on, which also allows waking) |
| `button.<app>_keep_awake_1_hour` | `select.<app>_keep_awake` → 1 hour |
| `button.<app>_restart_now` | Turn the awake switch off and on, or use Stowaway's own page |
| `sensor.<app>_next_restart` | `restart_schedule` attribute of `sensor.<app>_sleep_mode` |

The sleep mode and last woken by sensors need Stowaway 1.6.3 or newer; with older Stowaway the sleep mode is worked out from the idle time and last woken by stays unknown.

## Install

1. In Home Assistant, open **HACS**, search for **Stowaway**, install it, and restart Home Assistant. Or use this button:

   [![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Sat32blk&repository=stowaway-homeassistant&category=integration)

   Without HACS, copy `custom_components/stowaway` into your Home Assistant `config/custom_components/` folder.
2. In the Stowaway dashboard: **System Settings → Home Assistant → Create token** (Stowaway 1.6+; older versions: **Integrations → Home Assistant**). Copy it.
3. In Home Assistant: **Settings → Devices & services → Add integration → Stowaway**. Enter Stowaway's address (e.g. `192.168.1.2:8880`) and the token.

Home Assistant must be on your home network, unless you allowed the Stowaway dashboard from outside. If the token is revoked, Home Assistant asks for a new one.

Needs Stowaway 1.0.0 or newer and Home Assistant 2025.1 or newer. GPU sensors need Stowaway 1.7 (1.9 to also show them for apps that are asleep), and updating apps needs 1.9.

## Examples

**Switch media servers off while nobody's home, back on when someone arrives**

```yaml
automation:
  - alias: Media servers off while away
    triggers:
      - trigger: numeric_state
        entity_id: zone.home
        below: 1
        for: "00:15:00"
    actions:
      - action: stowaway.sleep
        target:
          entity_id: [switch.plex_awake, switch.jellyfin_awake]
        data:
          block: true          # leave this out to let remote streaming still wake them

  - alias: Media servers back when home
    triggers:
      - trigger: numeric_state
        entity_id: zone.home
        above: 0
    actions:
      - action: stowaway.allow_wake
        target:
          entity_id: [switch.plex_awake, switch.jellyfin_awake]
      - action: switch.turn_on          # optional: have Plex ready before you sit down
        target:
          entity_id: switch.plex_awake
```

**Keep Jellyfin awake during movie night**

```yaml
- action: select.select_option
  target:
    entity_id: select.jellyfin_keep_awake
  data:
    option: 4_hours
```

**Act on high CPU or GPU use**

The blueprint runs your actions when an app stays above a limit for a while. Without changes it sends a notification.

[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FSat32blk%2FStowaway-homeassistant%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fstowaway%2Fhigh_use.yaml)

**Keep the GPU free for Jellyfin: Tdarr sleeps while it's transcoding**

```yaml
automation:
  - alias: Tdarr makes way for Jellyfin
    triggers:
      - trigger: numeric_state
        entity_id: sensor.jellyfin_intel_gpu
        above: 10
        for: "00:02:00"
    actions:
      - action: stowaway.sleep
        target:
          entity_id: switch.tdarr_awake
      - wait_for_trigger:
          - trigger: numeric_state
            entity_id: sensor.jellyfin_intel_gpu
            below: 10
            for: "00:15:00"
      - action: switch.turn_on
        target:
          entity_id: switch.tdarr_awake
```

**Update an app at night, but not while it's busy**

```yaml
automation:
  - alias: Update Jellyfin at night
    triggers:
      - trigger: time
        at: "04:10:00"
    conditions:
      - condition: state
        entity_id: update.jellyfin_update
        state: "on"
      - condition: state
        entity_id: binary_sensor.jellyfin_busy
        state: "off"
    actions:
      - action: update.install
        target:
          entity_id: update.jellyfin_update
```

## Development

```bash
pip install pytest-homeassistant-custom-component home-assistant-frontend
pytest
```

## Support

If Stowaway saves you some resources (or some hassle), you can buy me a coffee. Thank you!

<a href="https://buymeacoffee.com/sat32blk"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="60"></a>

## License

MIT. See [LICENSE](LICENSE).
