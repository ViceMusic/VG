# Visual Graph 文件协议

VG 1.0.0 文件使用 UTF-8 JSON，扩展名为 `.vg`。VG 是可编辑数据来源。SVG 与 PNG 可由同一工程生成。

## 顶层

| 字段 | 含义 |
| --- | --- |
| `format`, `schemaVersion` | 分别为 `VG` 和语义版本号 |
| `metadata` | 工程 ID、名称、描述、作者、ISO 8601 创建和更新时间、tags 及 extensions |
| `canvas` | 背景色、grid（visible、size、color、snap）及 viewport（x、y、zoom） |
| `nodes`, `edges` | 必需的平面数组 |
| `assets`, `extensions` | 静态资源映射及工程扩展 |

## 节点和端口

节点包含稳定的 `id`、图形 `type`（当前为 rectangle）、`parentId`、`position`、`size` 和兄弟节点间的 `zIndex`。顶层节点的 parentId 为 null，子节点的 parentId 必须引用现有节点，父链不可形成循环。父节点移动会改变后代世界位置。节点尺寸与后代局部坐标独立。

- `style` 支持 fill、stroke、strokeWidth、strokeDasharray、borderRadius 和 opacity。
- `content` 包含 title、description、padding，以及独立的 titleStyle、bodyStyle。文字样式包含 fontFamily、fontSize、fontWeight、color 和 align（left、center、right）。
- `ports` 保存 id、type（input、output）、label、side、offset、dataType 和 extensions。side 为 top、right、bottom 或 left。offset 在 0 到 1 之间，沿横边从左到右，沿竖边从上到下。
- `flags` 支持 locked、hidden 和 allowChildren。隐藏容器时整个子树及其相关连线一起隐藏。
- `data` 保存领域数据，`extensions` 保存编辑器专用扩展。

## 连线

连线含有 id、type（connection）、source 和 target。两端分别保存 nodeId、可空 portId 以及 anchor（side、offset）。有 portId 时它必须属于指定节点，位置以端口为准。删除端口时保留连线，将端口最后位置转成边缘锚点。删除节点时同步删除后代和关联连线。

`routing` 包含 type（straight、polyline）及 controlPoints。折线没有显式控制点时生成简单的直角路径。未来可增加其他 routing 类型。连线 style 保存 stroke、strokeWidth、strokeDasharray、markerStart、markerEnd、opacity；箭头标记可用 none 或 arrow。label 保存 text、position（沿路径长度的比例）、offset（垂直偏移）、fontSize 和 color。连线也支持 data 与 extensions。

## 坐标与版本兼容

- 屏幕坐标相对于画布左上角，以 CSS 像素计。屏幕坐标 = 世界坐标 × viewport.zoom + viewport 偏移。
- 顶层节点的位置用世界坐标，子节点的位置用父节点左上角为原点的局部坐标。手动控制点使用世界坐标。
- 工程、节点、端口和连线 ID 在同一工程中唯一。编辑器默认生成 UUID。导入会检查 ID、父链、端点引用、几何字段和必要结构，并补全可选字段默认值。
- `migrateVG` 是版本迁移入口。目前接受 1.0.x，其他版本会报错。导入会保留未知字段及扩展内容。新增类型可携带额外数据，其当前显示方式取决于已有渲染能力。

以下是一个最小工程。多层嵌套、端口和跨容器连线可参阅 [完整示例](../examples/example.vg)。

```json
{
  "format": "VG",
  "schemaVersion": "1.0.0",
  "nodes": [{"id": "input-module", "position": {"x": 100, "y": 80}}],
  "edges": []
}
```
