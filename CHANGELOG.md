# Changelog

## 3.1.0-beta.11 — 2026-12-23

### Combined lights right and correct sub-button states

- Combined light toggles now sit at the right end of the sub-button row on separators and area cards, after every
  other domain's buttons (the light group keeps its `g_main_0` scope, a flex `order` moves it visually).
- Separator sub-buttons only use the accent colour for their own active state: a switch or button helper that is off
  no longer turns accent-coloured just because another sub-button in the same separator is on.
- Area-card sub-buttons of other domains no longer inherit white text from an active combined-light group; the
  light-only colour rule now sits in the combined-light styles.

## 3.1.0-beta.10 — 2026-12-22

### The `default` selector

The reserved token `default` can now be used in the selector fields of a section (`cards`, `separator_buttons`,
`sub_buttons`, `inline_buttons`) and is replaced at generate time with the shipped selector(s) of the same view,
section and field — as a single value or spliced into a list. Built-in sections can therefore be extended without
repeating their defaults. Only the exact token is replaced (selectors containing `default` stay untouched); in a
section or field without a shipped default the token is dropped with one console warning. `card_variants` keys have
no default and do not support the token.

## 3.1.0-beta.9 — 2026-12-22

### Area and floor labels

Entities without a room can now be placed with labels: `area_<area_id>` puts an entity into an area (its floor
follows the area) and `floor_<floor_id>` puts it on a floor without an area. Both accept the `bonbon_` prefix and
work wherever placement is resolved (floor separators on the home view, area scoping, area views). Labels are
overrides and win over the registry assignment; entity labels win over device labels and the first matching label
wins. An id missing from the registry is ignored with one console warning, and several matching labels are reported
once with the one that is used.

## 3.1.0-beta.8 — 2026-12-22

### Home Assistant naming with name labels

Card names now follow Home Assistant's composed entity display names (`hass.formatEntityName`, HA 2026.11+):
`entity.name` is the HA display name instead of the legacy `friendly_name`, with the new `entity.entity_name`
carrying the entity's own name part. Older Home Assistant frontends fall back to the previous `friendly_name` chain.

- New `name_<parts>` labels (and the `bonbon_name_<parts>` alias) on an entity or its device compose a card name from
  `parent_device`, `device`, `area`, `floor` and `entity` in the order written (e.g. `name_device_entity`). Entity
  labels win over device labels; an invalid label or an ambiguity between several name labels is reported once in
  the console.
- Built-in HA cards (e.g. `weather-forecast`) take a HA name config object or array in `card_variants` `name`, which
  HA resolves live; without a `name` they show HA's default composed name (or a name label's config). Custom cards
  (Bubble Card, Mini Graph, other `custom:` cards) get the configured name or the entity's display name as a string
  snapshot computed at generate time; a HA name config is converted with the formatter.
- `name: entity.name` is removed from `card_defaults` and `miniGraphCardTemplate`, since the builder now applies the
  name policy centrally. Sub-buttons follow the same custom-card name policy, using a matching variant's string name
  or the entity's display name.
- New section option `name_parts` to compose the card names of a whole section without labelling every entity. It
  takes the same tokens as the labels — as a string (`entity`, `area_device_entity`) or as a list
  (`[area, device, entity]`); `false` turns it off. An invalid value is reported once with the offending value and
  ignored (treated as unset).
- Name precedence is now: explicit variant/card `name` > entity/device `name_*` label > section `name_parts` > HA
  default. Built-in cards get the name config from the label or `name_parts` and resolve it live in HA; custom cards
  and sub-buttons get it formatted to a string. The `name: auto` weather separator title follows the same resolution.
- The section option `prefix` is deprecated in favour of `name_parts` and will be removed in v4.0.0. It is mapped
  automatically in `upgradeConfig` when a section sets no `name_parts`: `area` → `[area, device, entity]`, `floor` →
  `[floor, area, device, entity]`, `device` → `[device, entity]`; unknown values are left alone. The runtime prepend
  is gone, so no prefix is duplicated.
- The runtime `:hide()` entity resolution receives the name formatter too, so runtime names match the generated ones.
- The shipped `bonbon_environment` section sets `name_parts: entity`, so the climate sensor cards in area views show the
  entity name only (e.g. `Temperatur`) instead of the device prefix.

### Combined lights keep other domains on the separator

With `separator_combine_lights` set, every non-light button on the same separator broke: in `when-on` mode all
buttons without an active background were hidden (sensors, binary sensors, weather) and an on switch replaced the
light toggle, in `always` mode an on switch flipped the light button to "off" so the lights could not be turned on
and the light rules recoloured and reshadowed every button in the row. The combined light pairs now live in their
own sub-button group (`g_main_0`), the rest of `separator_buttons` in the following group, and the light rules —
including their `:has()` checks — only target `g_main_0`. The combined `light.turn_on` / `light.turn_off` target is
built from the matched `light.*` entities only, and the light styles are only emitted when a light matched. Other
domains stay normal buttons; explicit YAML card objects in `separator_buttons` no longer throw while a light is
combined. `sub_combine_lights` on area cards gets the same treatment: combined lights in `g_main_0`, every other
`sub_buttons` entry flat next to them in its own group, and the `bubbleAreaSubButton*` / `bubbleAreaBase` light rules
scoped to `g_main_0`.

## 3.1.0-beta.7 — 2026-12-10

### Sub-buttons toggle instead of opening more-info

A sub-button on a separator or an area card opened the more-info dialog for every entity, so a `switch.*` — or a
`light.*` without `separator_combine_lights` — could not be toggled there at all: the button looked like a toggle
(filled while on) but never changed the state. The tap action now comes from the same `card_variants` entry the
entity's card gets: lights, switches, locks, valves, fans, humidifiers, water heaters, input booleans, automations,
scenes and scripts toggle, `button.*` and `input_button.*` press (so their sub-button no longer opens a dialog that
offers an unrelated action). `separator_combine_lights` / `sub_combine_lights` keep their `light.turn_on` /
`light.turn_off` call, which overrides the variant action, and everything without a variant action — sensors,
binary sensors, media players and friends — keeps `more-info`.

### A broken view no longer takes the dashboard down

A single malformed entry used to throw inside `generate()` and replace the whole dashboard with the Error card —
every view lost, and the message pointed at an internal line instead of the config. Three cases are now skipped and
named in the console instead:

- a view without `sections` (`views: { energy: { title: … } }`, or `cards:` written at view level the way a plain
  HA dashboard does it),
- a section written as `false`, `0` or a string (`bonbon_security: false`),
- a built-in view switched off as a value, `views: { bonbon_home: false }` / `views: { bonbon_area: false }`.

`upgradeConfig` resolves its sections through a guard now, so the back-compat mappings never assume `bonbon_home`
and `bonbon_area` still exist.

### Weather forecast actually renders for a migrated config

`show_forecast: true` and `show_weather_card: true` were passed through to the weather card's `forecast_type` as the
boolean `true`. Home Assistant validates that field against `daily | hourly | twice_daily`, so the forecast
subscription was rejected and the card rendered without a forecast. Both options now normalise to `'daily'` — the
same fallback HA's own weather card editor uses. The deprecation notice names `forecast_type: daily` in its
replacement text, and `show_forecast: false` no longer produces the nonsense hint "put the label `forecast_false`
on the weather entity".

### Smaller fixes

- `getColorsFromColor` returns non-hex input unchanged. A malformed accent colour (`#zzz`) used to become
  `hsl(NaN, NaN%, NaN%)` and silently stripped the accent colour from every card.
- Removed an unused `prev_margin_var` the view transform computed per section.

## 3.1.0-beta.6 — 2026-11-20

### Deprecation hints: rendered code and accurate replacements

The notice used to print its backticks literally, because the card is a plain element and no longer a Markdown
card. Backtick-marked identifiers are now converted to real `<code>` chips after escaping, so paths, option names
and selector strings render as code instead of raw punctuation.

The advice itself was rewritten against `upgradeConfig` and now depends on the option's value and its section:

- `show_temperature` / `show_humidity` / `show_co2`: only `false` does anything. A `true` line is the shipped
  default and is reported as "no effect, delete it"; a `false` line names the list to edit (`inline_buttons` in
  `bonbon_areas`, `cards` in `bonbon_environment`) and warns that the entry ships in the defaults otherwise.
- `show_floor_lights_toggle` / `show_area_lights_toggle`: the replacement is quoted with the value you actually
  set (`separator_combine_lights: always`, not a bare option name), the target is section-aware
  (`sub_combine_lights` in `bonbon_areas`, `separator_combine_lights` in `bonbon_lights`), and a `false` value
  also names the second key the old option cleared (`separator_buttons` / `sub_buttons`).
- `show_graphs`: both variants the upgrade creates are named (`sensor.*` and `binary_sensor.*`).
- `show_forecast`: `daily`/`hourly` point at the shipped label variants instead of a variant the user would have
  to write.
- `show_weather_card` / `weather_entity_id`: phrased as the thing to write, not as "use X instead".

## 3.1.0-beta.5 — 2026-11-20

## 3.1.0-beta.4 — 2026-11-20

### Dismissable deprecation notice

The warning card about deprecated options is now dismissable: a ✕ in its corner hides it, and the dismissal is
remembered per dashboard in `localStorage` for the running version only — so the notice returns with the next
update instead of after every reload. If storage is unavailable the notice simply stays visible, and the console
warning is unchanged. The card is no longer a Markdown card but a small element the strategy registers
(`custom:bonbon-deprecation-notice`), because the button has to write the storage key and remove the card from the
view. Hiding it also takes the now-empty section out of the view, so the notice does not leave a blank strip
behind. The notice text is escaped before it goes into the DOM, so a crafted config key cannot inject markup.

The card also uses the strategy's own panel styling instead of Home Assistant's default card shadow: flat body in
`--bonbon-<panelUrl>-card-background`, radius from `--bonbon-<panelUrl>-border-radius`, and the same overlay shadow
the generated cards paint as `::after` (`--bonbon-<panelUrl>-box-shadow`), so it sits in the dashboard like every
other card and follows light/dark mode and `styles` overrides. Measured on the running dashboard, its computed
`::after` shadow is byte-identical to a generated Bubble card's.

## 3.1.0-beta.3 — 2026-11-20

### Slider card shadow

Slider cards (dimmable lights, `button_type: slider`) no longer sit flat next to their neighbours. Bubble adds
`bubble-button-slider-container` to the *same* element that carries the panel-shadow overlay, so the `clip-path`
that rounds the range fill also cut away the outer half of that overlay. The shadow is now painted on `ha-card`
for those cards as well, while the fill keeps its clip. Measured on the running dashboard: the pixels right below
the bottom edge fell from a 207→211 gradient to a flat 215 without the fix and match a normal card again with it.

## 3.1.0-beta.2 — 2026-11-20

### Fixed

- The sibling modules can no longer be pinned to a stale cached copy: the cache tag falls back from `hacstag` to
  HA's own `v` resource version and then to `VERSION`, so a dashboard resource without `hacstag` no longer
  requests them as `?hacstag=null`. HA serves `/local/` with a 31-day max-age, so such a URL kept the siblings of
  the first load; right after the 3.1.0-beta.1 update that surfaced as `trackSliderValueContrast is not a
  function` and as `undefined` for every other newly added export.

## 3.1.0-beta.1 — 2026-11-20

### Deprecation notice in the dashboard

A dashboard that still uses a deprecated option now says so where you see it: a Markdown card at the top of the
first view names the option's path in the config and the option that replaces it, and the same list is logged to
the browser console. Nothing else changes — every deprecated option keeps working until v4.0.0 — and the card
disappears as soon as the config no longer contains it.

The notice is derived from the raw user config, before the defaults are merged, so it never fires on the shipped
config and an option that `upgradeConfig` derives (`show_weather_card` → `show_forecast`) is not reported twice.
It covers `actions`, the section options `show_graphs` and `show_forecast`, and the v2-era options
(`show_weather_card`, `weather_entity_id`, `show_temperature`, `show_humidity`, `show_co2`,
`show_floor_lights_toggle`, `show_area_lights_toggle`).

### Slider value fill

Bubble Card paints the range fill proportionally, but the generated cards force the whole body to the accent colour
when an entity is on — so once the drag ended a light looked purely binary. The fill is therefore full height and
edge to edge again: the filled part is painted in the body's accent (exactly the configured colour), and the empty
remainder is dimmed 16 % by the fill's own spread shadow, so the active area keeps its colour while the rest reads as
inactive. The icon and name are lifted above the fill so they stay readable. While the card is being dragged nothing
changes — Bubble's own fill and value readout stay exactly as they were, except that the readout switches to white as
soon as the fill edge passes its centre (Bubble exposes the fill only as an inline transform, so a small pointer hook
toggles the attribute the stylesheet reacts to).

### Icon actions

The icon and the card body are separate action targets in Bubble Card: the body follows `button_action`, the icon
the card-level `tap_action`/`hold_action`. The generated cards only configured the body, so long-pressing the icon
did nothing and the two could drift apart.

- The icon now taps exactly like the button: `applyIconActions` copies `button_action.tap_action` onto the card
  level (toggle on lights, switches and friends, press on `button.*`/`input_button.*`, more-info elsewhere).
- Long-pressing the icon opens `more-info`. Cards that define their own hold action keep it — the area cards still
  navigate to the area settings on the icon.
- Card-level `tap_action` entries were dropped from `defaultConfig` and the shipped variants: `button_action` is
  the single source, so the two can no longer disagree. Your own `tap_action`/`hold_action` in `card_defaults` or
  a variant still overrides the derived value, and double-tap stays unset.

### Version in the console log

The strategy now logs the release it is running: `bonbon-strategy.js` exports `VERSION` and prints it in the load
banner (`🍬 Bonbon Strategy v3.1.0`). The dev loader adds the served files' `Last-Modified` date
(`Bonbon Strategy v3.1.0-dev geladen — Dateien vom 19.11.2026, 12:40:07`), so a released version can be told apart
from a local working copy without opening a file. Both are dev-only output — no config, no visual change.

### Card variants

Every card that Bonbon generates for an entity is now coming from a **card variant** instead of being built by
hard-coded, domain-specific logic. Variants are matched to entities by an entity selector and are merged over the
shared `card_defaults` skeleton, so weather forecasts, Mini Graph cards and Bubble Cards are all handled the same way.

- New top-level config key `card_variants`: an ordered map of `entity selector -> card definition`. The **last
  matching variant wins**, so generic variants come first and more specific ones follow; the `*` catch-all
  is only used when nothing else matched.
- New top-level config key `card_defaults`: the skeleton every Bubble Card variant is deep-merged over (`type`,
  `card_type`, `button_type`, `entity`, `name`, the default `more-info` actions). A variant only lists what differs
  from it; non-Bubble variants (weather forecast, Mini Graph, custom cards) inherit nothing, and `inherit: false`
  opts a variant out.
- Variant selectors support context filters `[view=...]` and `[section=...]`, matched against the view and
  section a card is rendered in instead of the entity. This replaces per-section variant maps: the shipped
  environment graph variants and the weather card scoping are regular entries in the global map
  (`sensor.*[section=bonbon_environment]`, `weather.*[section=bonbon_weather]`).
- Variant string values support placeholders, resolved per matched entity: `entity.entity_id`, `entity.name`,
  `entity.area`, `entity.area_id`, `entity.floor`, `entity.floor_id`, `entity.device`, `entity.device_id`,
  `entity.labels`, any `entity.attributes.<attribute>` and `area.<attribute>`.
- Variants using a custom card that is not installed are skipped, so the next matching variant applies.
- The `forecast_daily`, `forecast_hourly` and `forecast` labels keep working: they ship as label-scoped variants
  and win over a section's `show_forecast`.
- Precedence: `card_defaults` < shipped variant < deprecated section options (`show_graphs`, `show_forecast`) <
  your own variants.
- `show_graphs` and `show_forecast` are **deprecated** and will be **removed in v4.0.0**. They keep working
  (applied as `[section=...]` variants in the global map, which a variant you wrote for that section
  overrides) but are no longer part of the shipped defaults.

The shipped variants reproduce the previous appearance: dimmable lights as brightness sliders, all other lights
and togglable domains as switches, climate, media player, cover and select cards, persons and binary sensors as
state cards, and a fallback state card for everything else. `button.*` and `input_button.*` press the entity
instead of toggling it, which never did anything on those domains.

### Deprecated: `actions`

The `actions` option is deprecated in favour of card variants and no longer has a default. If you continue to
configure it, it is still applied on top of the generated Bubble card, exactly as before — an explicit YAML card
in `cards` still wins over it. **Please migrate your `actions` block to card variants:** copy the domain you
customized into `card_variants` and set
`tap_action`/`button_action.tap_action` explicitly, as shown in the README ("Deprecated: button actions").

### Fixed

- The weather section keeps its configured `name`, `icon` and `separator_buttons` again. `upgradeConfig` mapped
  `show_weather_card` / `weather_entity_id` by forcing the section to `auto` on every run, which overrode user
  config and made the documented translation example impossible.
- A `card_mod` block in object form (`style: { 'ha-card': … }`) is passed through unchanged instead of being
  string-concatenated into `[object Object]`.
- `order_<area_id>_<number>` labels survive the second resolution pass in area views, where cards used to be
  re-sorted alphabetically.
- Sections that share a fixed column keep their generated card-mod styles (`display` / row-gap variables), so
  `:hide()`-based empty-section hiding works in multi-column views.
- Areas pointing at a floor that no longer exists are shown in the "Areas" section instead of disappearing, and an
  area without a `labels` array no longer throws.
- `inline_buttons: null` no longer breaks the area card, and Mini Graph cards get their `line_color` even when
  card-mod is not installed.
- Entities that a selector pulls in with `[hidden=*]` or `[entity_category=*]` keep their card variant:
  variant matching resolves selectors without the default hidden/diagnostic filtering, so such an entity
  is no longer rendered as the plain `*` fallback card.
- An empty YAML node (`bonbon_persons:`, `styles:`, `views:`) means "not configured" instead of crashing
  the dashboard: `mergeDeep` ignores `null`/`undefined` values, so the shipped default stays in place.
- `card_mod` in string shorthand (`card_mod: "ha-card { … }"`) no longer throws; it is used as the style
  and the global CSS is prepended to it. Object forms are still passed through unchanged.
- Area cards no longer link into area views that were disabled (`bonbon_area: { disabled: true }`), and
  they no longer receive the `bubbleButtonNonBinary` styles, which only apply to cards with an entity.
- The deprecated section options tolerate `inline_buttons` / `cards` being a single selector, `null` or
  `false` instead of an array.
- Documentation: the manual install list names `bonbon-strategy-templates.js`, the CSS variables use their real
  per-dashboard names (`--bonbon-<panelUrl>-…`), and the `order_<view_key>_…` examples use the actual view key.
