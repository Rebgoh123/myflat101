# Myflat101

A free home planner that runs in your browser. Upload your floor plan or draw one, then hack walls, build carpentry, add false ceilings, choose floors and colours, furnish the rooms, walk inside and take photos.

It works best on a computer, and also on a phone. There is no account and no AI inside.

**[Open Myflat101](https://rebgoh123.github.io/myflat101/)**

![An example home in 3D, furnished in the Japandi theme](docs/home.webp)

| Pick a layout | Pick a theme |
|---|---|
| ![Layout ideas for the example home, with the open kitchen chosen](docs/layouts.webp) | ![Six furniture and colour themes, with Japandi chosen](docs/themes.webp) |
| **See the plan with its sizes** | **Walk inside** |
| ![The example home as a 2D plan with room sizes](docs/plan.webp) | ![Standing in the living room of the example home](docs/walk.webp) |

The home in these pictures is made up.

## Your plan stays with you
Plans and homes are kept in your own browser. They are not sent anywhere. Clearing the browser's data removes them, so press **Save** to keep a file of your home.

## Run it on your computer
You need [Node.js](https://nodejs.org).

```bash
npm install
npm run dev
```

It opens at http://localhost:5188. `npm test` runs the automatic checks.

`npm run build` makes a website in `dist/web` and a single file, `dist/Myflat101.html`, that opens with a double-click.

## Optional: realistic 360° tours with Blender
Everything else works without this. You need a Mac with an Apple chip (M1 or newer), macOS 14 or newer, and 3 GB of free space.

1. **Install.** Open the website in Chrome or Edge, press **Extra: make realistic 360° tours with Blender** and download the setup file. Open Terminal and run `bash ~/Downloads/myflat101-3d-setup.sh`. It downloads Blender from blender.org into a folder called "Myflat101 3D".
2. **Switch it on.** It starts by itself after installing. Next time, double-click **Start Myflat101 3D** in that folder and keep its window open.
3. **Connect.** Press **Connect** in the same guide, then **Allow** when the browser asks. In the copy you download, your Mac asks instead, only the first time.
4. **Make a tour.** Open your home, then choose **Take a photo**, **360° tour** and **Make tour**. **Save to share** makes one file that opens on any computer.

The pictures are made on your own computer. If you host your own copy of the website, download the setup file from your copy, so the photo tool accepts it.

## Add furniture from a shop, with your own AI
Open this folder with an AI agent and give it a shop link, PDF or photo. [AGENTS.md](AGENTS.md) tells it what to do. You can also do this inside the app, without the code.

## Please note
- This is a planning aid. It is not approval from HDB or your building's management, and not a contractor's drawing. Whether a wall can be removed must be checked with them.
- Measurements read from a plan can be wrong. Check them on site before you order anything.
- Shop names and prices were looked up at one time and may have changed. Myflat101 is not connected with any shop, and shapes are close matches, not exact copies.

## Licence
The code is under the [MIT licence](LICENSE). See [CREDITS.md](CREDITS.md) for models and textures.
