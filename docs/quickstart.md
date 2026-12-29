# Watering Project — quickstart

Plant moisture overview for Home Assistant. The integration decides everything
(discovery, battery clock, verdicts, notifications); the card only draws it.

## 1. Install

Pick the route that matches your Home Assistant version. None of them needs Node, npm
or Python on the Home Assistant host: the card bundle is committed build output.

### Home Assistant 2026.11+ — Marketplace (native)

HACS no longer runs on 2026.11 and newer; the built-in **Marketplace** replaced it.

1. **Settings → Marketplace**. The first time, accept the community-content warning
   ("I understand the risks and agree" → Continue) — nothing can be installed before that.
2. Top-right **Add from link** → `https://github.com/Mixermachine/WateringProject` →
   **Add** (the project is not in the Marketplace's curated catalog yet).
3. Open **Watering Project** → **Install** → confirm. Wait for *Version v0.3.1 installed*.
4. Click **Set up** (or *Settings → Devices & services → Add integration → Watering
   Project*) and confirm the dialog. No restart is needed.

The repository card shows *Requires Home Assistant 2026.10.0 or newer* — that floor
comes from `hacs.json` in the release.

### Home Assistant 2026.10 only — HACS

1. HACS → top-right **⋮** → **Custom repositories** →
   `https://github.com/Mixermachine/WateringProject`, type **Integration** → **Add**.
2. Open **Watering Project** → **Download** → confirm the version.
3. **Restart Home Assistant** (HACS asks for this).
4. *Settings → Devices & services → Add integration → Watering Project → Submit*.

### Manual (any supported version, no Marketplace, no HACS)

Copy the **whole** folder `custom_components/watering_project/` to
`/config/custom_components/watering_project/` on your Home Assistant host. The folder
name must be exactly `watering_project`.

### Home Assistant OS / Supervised

Build the zip once on your computer (`python scripts/package_integration.py` →
`dist/watering_project.zip`, one top-level `watering_project/` folder), then pick one
route:

- **Samba share** add-on (easiest): configure a user, open
  `\homeassistant\config\custom_components` in Explorer/Finder, drop the
  unzipped `watering_project` folder there.
- **Advanced SSH & Web Terminal** add-on: upload the zip to `/config` (SFTP or
  `scp`), then

  ```bash
  cd /config/custom_components
  unzip -o /config/watering_project.zip
  ha core restart
  ```

- **File editor** add-on: can create files but not upload folders — only usable if
  you paste every file by hand. Not recommended.

Verify the nesting: `/config/custom_components/watering_project/manifest.json` must
exist. A double folder (`watering_project/watering_project/`) is the usual "integration
not found" cause.

Restart Home Assistant (`ha core restart` or Settings → System → Restart).

## 2. Add the integration

**Settings → Devices & services → Add integration → Watering Project.**

Requirements for a plant to be discovered:

- a `sensor` with `device_class: moisture` and unit `%`
- it must have a state object (an entity that never reported cannot be classified)
- the device must not look like a leak sensor (name/model containing `leak`,
  `flood`, `aquarium`, …) unless you add it explicitly

Battery (`device_class: battery`) and temperature sensors on the same device are
picked up automatically when present.

## 3. Configure

Open the integration's **Configure** dialog:

| Option | Default | Meaning |
| --- | --- | --- |
| `moisture_default` | 70 | Below this (%), a plant is too dry |
| `battery_suspect_days` | 30 | Flat battery for this long makes the reading untrustworthy |
| `include_devices` / `exclude_devices` | empty | Overrides the automatic keyword exclusion |
| `notify_enabled` + `notify_service` | off | Phone push when plants need water |
| `notify_repeat_hours` | 24 | Repeat interval while a drought continues (0 = never repeat) |
| `notify_url` | empty | Opened when the notification is tapped; set it to `/watering-project` so taps land on the plant tab |

Hysteresis is fixed: a plant that is already dry only counts as watered again at
`moisture_default + 5`.

The card infers when a plant was last watered from a rapid rise in moisture
(10 points or more between two readings at most 2 hours apart) and shows it as
*Last watered* in the expanded row. Nothing to configure.

## 4. Open the sidebar tab

Nothing to install here. The integration registers its own sidebar entry
(`Watering Project`, sprout icon) when it is set up — no Lovelace resource, no
dashboard, no YAML.

- The tab appears **without a reload**, also in a browser that was already open
  before the integration was added: Home Assistant notifies the frontend when the
  panel is registered.
- The tab has the same top bar as Home Assistant's other screens: a back button in
  the top-left corner (returns to the previous page) and the title *Watering
  Project*.
- Removing the integration removes the tab again (same live update).
- The top bar also has a **List / Cards** switch. Cards keep the same sections, rooms and
  order but show name, moisture and battery at a glance; the grid adapts its column count to
  the window width, and the choice is remembered in the browser. Click a card to expand its
  details.

### Want the card on a normal dashboard too?

Optional, and the only case that needs a resource: **Settings → Dashboards → ⋮ →
Resources → Add** → paste
`/watering_project/watering-project-card.js?v=0.3.1` (Home Assistant 2026.10 asks
for no type; older versions offered "JavaScript Module"). Then **Add card** →
*Watering Project*. Without a resource the card is not in the picker, but the
sidebar tab works regardless.

## 5. Automations

Everything the card shows is also a real entity:

- `binary_sensor.<plant>_needs_water` — `on` when that plant is too dry
- `sensor.<plant>_status` — `dry`, `healthy`, `no_data`, `suspect_battery`

Home Assistant 2026.10+ puts the room in front of the entity id when the plant's device has
an area: a sensor in *Kitchen* becomes `binary_sensor.kitchen_ficus_needs_water` and
`sensor.kitchen_ficus_status`. The plant device suggests the area its sensor already sits in,
so the *Name and assign* dialog after setup comes up with that room prefilled.
- `binary_sensor.watering_project_plants_need_water` — any plant thirsty
- `sensor.watering_project_plants_needing_water` — count

Example:

```yaml
automation:
  - alias: Water the plants
    triggers:
      - trigger: state
        entity_id: binary_sensor.watering_project_plants_need_water
        to: "on"
    actions:
      - action: notify.mobile_app_my_phone
        data:
          title: Plants need water
          message: "{{ states('sensor.watering_project_plants_needing_water') }} plant(s) are thirsty"
```

## Troubleshooting

- **No plants found** — check `device_class: moisture` and unit `%` on the sensor,
  and that the device is not excluded. **Settings → Devices & services → Watering
  Project → Configure** lists excluded devices in the card footer.
- **Battery shows 0 % for weeks** — expected for rechargeable sensors. From the
  first flat reading the folded row shows a `low battery` badge; after
  `battery_suspect_days` (default 30) the plant moves to section 1 and a repair
  issue appears, and it will not be reported as thirsty while the battery is
  suspect.
- **"The integration is still on the previous version"** — right after an update and before
  Home Assistant restarts. The tab works; restart Home Assistant to load the new integration.
- **"Card and integration versions do not match"** — the browser script and the running
  integration are from different releases; the message names the side that is behind.
  Right after an update the running integration is still the old one until Home Assistant
  restarts (Python modules are only re-imported on start): **restart Home Assistant**.
  Upgrades from 0.2.4 onward keep reading the previous payload schema, so this only shows
  up for a genuinely incompatible pair.
- **Tab missing** — the panel is registered when the config entry is set up, and an
  open browser is told automatically; if it is missing, reload once and check that
  the entry says *Loaded*. If the entry is unloaded/disabled, the tab stays but the
  card shows its `not_loaded` row.
- **Diagnostics** — Settings → Devices & services → Watering Project → ⋮ →
  Download diagnostics. Identifiers and labels are hashed.
