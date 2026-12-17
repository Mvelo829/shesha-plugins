# Styling and layout on mobile

Contents: layout model · style resolution · what is dropped · screen recipe · icons · testIDs · theme

## 1. Layout model

Mobile layout is **React Native flexbox**, not the web grid. `formSettings.layout/labelCol/wrapperCol/colon/size` and `labelAlign` are ignored (labels render above inputs). Build screens from `container` nodes using `direction`, `justifyContent`, `alignItems`, `flexWrap`, `gap`, `padding`, `margin`, `overflow`. The `columns` component exists (`columns[].flex`) but flex containers are simpler and what every seed uses; prefer `container direction:"horizontal"` for side-by-side.

`container.editMode:"readOnly"` disables the whole subtree (`pointerEvents:"none"`). `overflow:"scroll"` wraps children in a ScrollView and moves padding/flex/gap to `contentContainerStyle`.

## 2. Style resolution

`style` is a **code string** returning an RN style object:

```json
"style": "return { flex: 1, paddingHorizontal: 16, gap: 14 };"
```

Order: `mobile.style` > `tablet.style` > `desktop.style` > top-level `style` - the first non-empty wins; they do **not** merge. Device tiers (`mobile|tablet|desktop`) may also carry `width, height, min*/max*, stylingBox` (JSON string of margin/padding), `border`, `background`, `backgroundColor`, `borderRadius`, `font`. On a phone `mobile` wins.

Style expressions are sanitised for RN: `px` strings -> numbers, `rem`/`em` x16, `%` kept only for width/height/margin/padding, `fontWeight` stringified.

## 3. Dropped (CSS-only keys)

`border`, `borderTop/Bottom/Left/Right`, `boxShadow`, `textDecoration`, `transition`, `animation`, `cursor`, `outline`, `float`, `clear`, `backgroundImage/Size/Position/Repeat`, `gridTemplate*`. Use RN keys: `paddingHorizontal`, `marginTop`, `borderWidth` + `borderColor` + `borderRadius`, `backgroundColor`, `shadowColor`/`shadowOpacity`/`shadowRadius`/`elevation`. `fontSize`, `borderRadius` etc. must be numbers.

## 4. Screen recipe (from the seeds)

1. One root `container`: `parentId:"root"`, `overflow:"scroll"`, `style:"return { flex: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 14 };"`.
2. Cards: `container` children with border + radius + padding + gap.
3. Section titles: `sectionSeparator` with a `label` (shown unless `hideLabel:true`; `showLabel`, which some seeds carry, is not read).
4. Inputs inside cards; actions in a `buttonGroup` (`isInline:true`) at the bottom; a `validationErrors` component above the actions on forms that submit.
5. Give every component a unique `propertyName` - it drives testIDs and binding.

## 5. Icons

Ant Design v4 icon **names** (`FormOutlined`, `PhoneOutlined`, `UnorderedListOutlined`, ...) map to vector icons. An unknown name renders nothing.

## 6. testIDs

`<formName>.<propertyName|componentName|id>`; button-group/tile items use their `name`; tabs `<form>.tab.<name>`; datalist rows `<form>.item.<index>.<prop>`. Unique `propertyName`s prevent collisions; set an explicit `testID` when two components bind the same field.

## 7. Theme

Theme is **app-level** (`ShaDesigner ui.theme`, `ui.themeMode`; fonts default to Inter), not form-level. A form cannot restyle the toolbar; its `label` is the title. Do not try to port web design-system themes (`shesha-design-system` is web/AntD only).
