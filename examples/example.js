// Bundled first-run example, equivalent to example.vg.
globalThis.VG.example = {
  "format": "VG",
  "schemaVersion": "1.0.0",
  "metadata": {
    "id": "example-research-pipeline",
    "name": "Research Pipeline",
    "description": "A nested encoder–decoder workflow",
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z"
  },
  "canvas": {
    "grid": {
      "visible": true,
      "size": 20,
      "color": "#dbe3ef",
      "snap": false
    }
  },
  "nodes": [
    {
      "id": "input",
      "parentId": null,
      "position": {
        "x": 0,
        "y": 178
      },
      "size": {
        "width": 137,
        "height": 86
      },
      "style": {
        "fill": "#e1edff",
        "stroke": "#8cacf0",
        "borderRadius": 12
      },
      "content": {
        "title": "Input Data",
        "description": "Raw samples\n原始样本"
      },
      "ports": [
        {
          "id": "input-out",
          "type": "output",
          "side": "right",
          "offset": 0.5,
          "label": ""
        },
        {
          "id": "input-source",
          "type": "input",
          "side": "top",
          "offset": 0.5,
          "label": "Source Data"
        }
      ]
    },
    {
      "id": "pipeline",
      "parentId": null,
      "position": {
        "x": 207,
        "y": 0
      },
      "size": {
        "width": 466,
        "height": 375
      },
      "style": {
        "fill": "#f4f6ff",
        "stroke": "#a6b7e4",
        "borderRadius": 12
      },
      "content": {
        "title": "Model Pipeline",
        "description": "Encoder–decoder workflow"
      },
      "ports": []
    },
    {
      "id": "encoding",
      "parentId": "pipeline",
      "position": {
        "x": 24,
        "y": 75
      },
      "size": {
        "width": 208,
        "height": 154
      },
      "style": {
        "fill": "#e9e7fb",
        "stroke": "#b1a4dc",
        "borderRadius": 12
      },
      "content": {
        "title": "Encoding Stage",
        "description": "Feature extraction"
      },
      "ports": []
    },
    {
      "id": "encoder",
      "parentId": "encoding",
      "position": {
        "x": 24,
        "y": 65
      },
      "size": {
        "width": 152,
        "height": 72
      },
      "style": {
        "fill": "#efe4ff",
        "stroke": "#aa8add",
        "borderRadius": 12
      },
      "content": {
        "title": "Encoder",
        "description": "Extract features"
      },
      "ports": [
        {
          "id": "encoder-in",
          "type": "input",
          "side": "left",
          "offset": 0.5,
          "label": ""
        },
        {
          "id": "encoder-out",
          "type": "output",
          "side": "right",
          "offset": 0.5,
          "label": ""
        }
      ]
    },
    {
      "id": "latent",
      "parentId": "pipeline",
      "position": {
        "x": 286,
        "y": 127
      },
      "size": {
        "width": 156,
        "height": 106
      },
      "style": {
        "fill": "#e0f5eb",
        "stroke": "#70b99d",
        "borderRadius": 12
      },
      "content": {
        "title": "Latent Representation",
        "description": "Compact feature vector\n潜在表征"
      },
      "ports": [
        {
          "id": "latent-in",
          "type": "input",
          "side": "left",
          "offset": 0.5,
          "label": ""
        },
        {
          "id": "latent-out",
          "type": "output",
          "side": "bottom",
          "offset": 0.5,
          "label": ""
        }
      ]
    },
    {
      "id": "decoder",
      "parentId": "pipeline",
      "position": {
        "x": 286,
        "y": 283
      },
      "size": {
        "width": 156,
        "height": 68
      },
      "style": {
        "fill": "#ffeadc",
        "stroke": "#dfa67f",
        "borderRadius": 12
      },
      "content": {
        "title": "Decoder",
        "description": "Reconstruct output"
      },
      "ports": [
        {
          "id": "decoder-in",
          "type": "input",
          "side": "top",
          "offset": 0.5,
          "label": ""
        },
        {
          "id": "decoder-out",
          "type": "output",
          "side": "right",
          "offset": 0.5,
          "label": ""
        }
      ]
    },
    {
      "id": "output",
      "parentId": null,
      "position": {
        "x": 752,
        "y": 279
      },
      "size": {
        "width": 148,
        "height": 86
      },
      "style": {
        "fill": "#ffe6ed",
        "stroke": "#df96ab",
        "borderRadius": 12
      },
      "content": {
        "title": "Output",
        "description": "Reconstructed data"
      },
      "ports": [
        {
          "id": "output-in",
          "type": "input",
          "side": "left",
          "offset": 0.5,
          "label": ""
        },
        {
          "id": "output-feature",
          "type": "output",
          "side": "bottom",
          "offset": 0.5,
          "label": "Output Feature"
        }
      ]
    },
    {
      "id": "condition",
      "parentId": null,
      "position": {
        "x": 24,
        "y": 311
      },
      "size": {
        "width": 139,
        "height": 68
      },
      "style": {
        "fill": "#edf0f5",
        "stroke": "#a0aec2",
        "borderRadius": 12
      },
      "content": {
        "title": "Condition",
        "description": "Validation signal"
      },
      "ports": []
    }
  ],
  "edges": [
    {
      "id": "e-input",
      "source": {
        "nodeId": "input",
        "portId": "input-out",
        "anchor": {
          "side": "right",
          "offset": 0.5
        }
      },
      "target": {
        "nodeId": "encoder",
        "portId": "encoder-in",
        "anchor": {
          "side": "left",
          "offset": 0.5
        }
      },
      "routing": {
        "type": "straight"
      },
      "style": {
        "markerEnd": "arrow",
        "stroke": "#5c78be"
      },
      "label": {
        "text": "samples",
        "offset": 0
      }
    },
    {
      "id": "e-encoder",
      "source": {
        "nodeId": "encoder",
        "portId": "encoder-out",
        "anchor": {
          "side": "right",
          "offset": 0.5
        }
      },
      "target": {
        "nodeId": "latent",
        "portId": "latent-in",
        "anchor": {
          "side": "left",
          "offset": 0.5
        }
      },
      "routing": {
        "type": "straight"
      },
      "style": {
        "markerEnd": "arrow",
        "stroke": "#7863aa"
      },
      "label": {
        "text": "features",
        "offset": 0
      }
    },
    {
      "id": "e-latent",
      "source": {
        "nodeId": "latent",
        "portId": "latent-out",
        "anchor": {
          "side": "bottom",
          "offset": 0.5
        }
      },
      "target": {
        "nodeId": "decoder",
        "portId": "decoder-in",
        "anchor": {
          "side": "top",
          "offset": 0.5
        }
      },
      "routing": {
        "type": "straight"
      },
      "style": {
        "markerEnd": "none",
        "stroke": "#51977c"
      },
      "label": {
        "text": "",
        "offset": 0
      }
    },
    {
      "id": "e-output",
      "source": {
        "nodeId": "decoder",
        "portId": "decoder-out",
        "anchor": {
          "side": "right",
          "offset": 0.5
        }
      },
      "target": {
        "nodeId": "output",
        "portId": "output-in",
        "anchor": {
          "side": "left",
          "offset": 0.5
        }
      },
      "routing": {
        "type": "straight"
      },
      "style": {
        "markerEnd": "arrow",
        "stroke": "#a16e55"
      },
      "label": {
        "text": "decoded",
        "offset": 0
      }
    },
    {
      "id": "e-condition",
      "source": {
        "nodeId": "condition",
        "portId": null,
        "anchor": {
          "side": "right",
          "offset": 0.5
        }
      },
      "target": {
        "nodeId": "encoding",
        "portId": null,
        "anchor": {
          "side": "bottom",
          "offset": 0.4
        }
      },
      "routing": {
        "type": "polyline"
      },
      "style": {
        "markerEnd": "none",
        "stroke": "#7c8ba3",
        "strokeDasharray": [
          6,
          5
        ]
      },
      "label": {
        "text": "validate",
        "offset": 6
      }
    }
  ]
};
