# Workflow Lens

ComfyUI can save the whole workflow inside the PNG it makes. Workflow Lens opens that image and draws the graph. It also reads ComfyUI JSON and n8n exports.

![Workflow Lens showing a seven step image workflow, with replay and export controls](preview.png)

## Try it

You need Python 3 or any other static file server, and a current browser. There is nothing to install.

```sh
git clone https://github.com/myriamlmiii/workflow-lens.git
cd workflow-lens
python3 -m http.server 8181
```

Open `http://localhost:8181`. Three examples are built in: an AI image, order routing and a batch loop. You can also download a sample PNG and drop it back in.

## What it does

- **Reads** ComfyUI PNGs, ComfyUI workflow or API JSON, and n8n workflow JSON.
- **Traces** a step to show what feeds it and what it feeds.
- **Replays** the graph one dependency stage at a time.
- **Exports** an SVG, or an `.excalidraw` file you can edit.

## Your files stay private

Files are read in the browser tab, and the page blocks network connections. The diagram uses general labels such as "Load model" and leaves out prompts, parameters, credentials and custom names. It still shows the shape of your process, so check a diagram before you share it.

## How it works

| File | Job |
| --- | --- |
| [`png.mjs`](png.mjs) | Finds the workflow text stored in the PNG |
| [`graph.mjs`](graph.mjs) | Turns each format into one graph, groups loops with Tarjan's algorithm and sorts steps into stages |
| [`render.mjs`](render.mjs) | Draws the diagram and builds both exports |
| [`app.mjs`](app.mjs) | Handles files, replay, zoom and the keyboard |

## Limits

- It cannot recover a workflow from a screenshot, a JPEG or a PNG whose metadata was removed.
- Replay shows dependencies. It does not run the workflow or predict which branch it takes.
- A loop appears once. Nested subgraphs stay collapsed.
- Graphs can have up to 250 steps and 1,500 connections. PNGs can be up to 32 MB and JSON up to 5 MB.

## Tests

```sh
node --test test/core.test.mjs
```

The [checks](.github/workflows/checks.yml) also open the app in Chrome and load an exported diagram with the real Excalidraw importer.

[MIT license](LICENSE)
