# History Tree

A Cursor extension with a custom tree view in the explorer.

## Features

- Custom tree view in the explorer sidebar
- Logging infrastructure for debugging
- TypeScript with strict type checking

## Development

```bash
npm install
npm run build
npm run watch
```

## Building

```bash
npm run build
```

## Packaging

Create a VSIX file for distribution:

```bash
npm run package
```

This will create a `.vsix` file in the root directory that can be installed in Cursor:
- Open Cursor
- Go to Extensions view (Cmd+Shift+X / Ctrl+Shift+X)
- Click "..." menu → "Install from VSIX..."
- Select the generated `.vsix` file

## Build, Package & Install

Build, package, and install the extension in one command:

```bash
npm run install
```

This will:
1. Build the TypeScript code
2. Package it into a VSIX file
3. Install it in Cursor (requires Cursor CLI to be in your PATH)

## Linting

```bash
npm run lint
npm run lint:fix
```
