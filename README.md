# hyper-tab-preview

Show a live terminal preview when hovering over tabs in Hyper.

![Preview](https://user-images.githubusercontent.com/placeholder/preview.gif)

## Features

- Live preview of terminal content on tab hover
- Full ANSI color support (16, 256, and truecolor)
- Theme-aware styling from your Hyper config
- Smooth fade-in animation
- Configurable size, delay, and appearance

## Installation

Add `hyper-tab-preview` to your Hyper config:

```js
module.exports = {
  plugins: ['hyper-tab-preview'],
  // ...
};
```

Or install locally:

```bash
cd ~/.hyper_plugins/local
git clone https://github.com/evanlivingston/hyper-tab-preview.git
```

Then add to `localPlugins` in your `.hyper.js`:

```js
module.exports = {
  localPlugins: ['hyper-tab-preview'],
  // ...
};
```

## Configuration

Add a `tabPreview` section to your Hyper config:

```js
module.exports = {
  config: {
    tabPreview: {
      previewWidth: 320,    // Preview width in pixels
      previewHeight: 220,   // Preview height in pixels
      previewDelay: 200,    // Delay before showing preview (ms)
      fontSize: 9,          // Font size in preview
      opacity: 0.95,        // Preview opacity
      previewLines: 30,     // Number of lines to show
      updateInterval: 500,  // Live update interval (ms)
      colorSupport: true,   // Enable terminal colors
      debug: false,         // Enable debug logging
    },
    // ...
  },
};
```

## How It Works

The plugin hooks into Hyper's terminal instances and extracts content directly from the xterm.js buffer. When you hover over an inactive tab, it renders a styled preview showing the last N lines of terminal output, complete with ANSI colors.

## License

MIT
