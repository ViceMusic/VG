# VG 文件怎么读

把 VG 想成一张画图清单。清单记着每个方框写什么、放在哪里，也记着每条线从哪个方框连到哪个方框。保存成 `.vg` 后，下次打开还可以继续改。导出的 SVG 是按这张清单画好的图，可以直接打开或放进文档。

## 一张泡茶流程图

这份例子可以用 UTF-8 保存为 `泡茶.vg`，再用 **Open VG** 打开。它画出「烧开水 → 泡茶」，其中「烧开水」放在「准备」方框里。

```json
{
  "format": "VG",
  "schemaVersion": "1.0.0",
  "metadata": { "name": "泡茶" },
  "nodes": [
    {
      "id": "prepare",
      "position": { "x": 40, "y": 30 },
      "size": { "width": 260, "height": 160 },
      "content": { "title": "准备" }
    },
    {
      "id": "boil",
      "parentId": "prepare",
      "position": { "x": 20, "y": 45 },
      "content": { "title": "烧开水" },
      "ports": [
        { "id": "hot-water", "type": "output", "label": "开水", "side": "right", "offset": 0.5 }
      ]
    },
    {
      "id": "brew",
      "position": { "x": 380, "y": 75 },
      "content": { "title": "泡茶", "description": "加入茶叶\n倒入开水" }
    }
  ],
  "edges": [
    {
      "id": "pour",
      "source": { "nodeId": "boil", "portId": "hot-water" },
      "target": { "nodeId": "brew", "anchor": { "side": "left", "offset": 0.5 } },
      "label": { "text": "倒水" }
    }
  ]
}
```

- `format` 和 `schemaVersion` 让编辑器知道文件是什么格式、该按哪一版规则读。`metadata` 记录图名等资料。
- `nodes` 是方框清单。每个方框的 `id` 是它的编号。同一张图可以有两个标题都叫「准备」的方框，编号必须各不相同。
- `position` 记录方框左上角的位置，`x` 向右，`y` 向下。「烧开水」有一个 `parentId`，所以它的位置从「准备」的左上角算起，向右 20、向下 45。移动「准备」时，「烧开水」会跟着走。
- `ports` 是方框边上的接线点。`offset: 0.5` 表示在那条边的正中间。`edges` 是连线清单，`source` 和 `target` 指明起点和终点。例子从「烧开水」右边的「开水」接线点出发，连到「泡茶」左边正中。用编号记住两端，移动方框后线也会跟过去。
- 例子省略了部分尺寸、颜色和线条样式，读取时会补上默认值。正式文件还可以用 `canvas` 记下背景、网格和观看位置，用 `extensions` 保存以后新增的资料。

## 从文件到画面

| 文件 | 负责的工作 |
| --- | --- |
| `vg-reader.js` | `readVG(input)` 接受 VG 文件里的 JSON 文字或已经读成对象的数据，补齐默认值，并检查编号是否重复、连线是否找得到两端、方框是否出现循环嵌套。检查通过后，编辑器才加载工程。 |
| `svg-exporter.js` | `exportVGToSVG(graph, options)` 按清单画出完整的 SVG。它会算出嵌套方框和连线的位置，即使某个方框当前在屏幕外也会导出。PNG 也从这份 SVG 生成。 |

在自己的 HTML 中使用时，按顺序加载 `vg-reader.js`、项目的 `js/geometry.js`、`svg-exporter.js`。两个入口分别位于 `VG['vg-reader'].readVG` 和 `VG['svg-exporter'].exportVGToSVG`。

[完整字段说明](VG_SPEC.md) · [科研流程图示例](../examples/example.vg)
