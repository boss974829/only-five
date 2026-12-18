# Only Five

YouTube recommendations from only the five channels you choose.

Long videos only. No Shorts, and no "for you" mix. Home and Up next show uploads from those five channels and nothing else.

## Install in Firefox

1. Clone this repo, or download it as a zip.
2. Open `about:debugging` in Firefox.
3. Choose **This Firefox**.
4. Click **Load Temporary Add-on**.
5. Select `extension/manifest.json`.

The add-on stays loaded until you quit Firefox. Keeping it after a restart needs a build signed by Mozilla.

## Pick your five

Open the Only Five button on the toolbar.

- Search a channel name, or paste an `@handle` or a channel link.
- Five is the limit. Remove one to swap it.
- On YouTube, the home feed and the Up next column are replaced.
- Search, your library, and the player stay as they are.
- **Show YouTube** hides the overlay. The brass **Only Five** chip brings it back.

Your channels stay in Firefox on this computer. They are not uploaded.

## Import a setup

If you already picked channels in the web companion, copy or download the JSON, then in the toolbar popup use **Import paste** or **Choose file**.

The file looks like this:

```json
{
  "v": 1,
  "channels": []
}
```

## What is in this repo

| Path | What it is |
| --- | --- |
| `extension/manifest.json` | Firefox add-on manifest |
| `extension/background.js` | Channel search and the video feed |
| `extension/content.js` | Home and Up next overlay on YouTube |
| `extension/popup.html` | Toolbar popup for picking channels |

## License

MIT
