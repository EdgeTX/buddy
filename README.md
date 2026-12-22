<p align="center">
  <img height="200" src=".github/media/header.png" alt="EdgeTX Buddy logo">

</p>

<p align="center">
  <a href="https://github.com/EdgeTX/buddy/actions">
    <img src="https://github.com/EdgeTX/buddy/workflows/pipeline/badge.svg" alt="Pipeline status">
  </a>
  <a href="https://codecov.io/gh/EdgeTX/buddy">
    <img alt="Coverage" src="https://codecov.io/gh/EdgeTX/buddy/branch/main/graph/badge.svg?token=B5ZM49925A">
  </a>
  <a href="https://github.com/prettier/prettier">
    <img alt="code style: prettier" src="https://img.shields.io/badge/code_style-prettier-ff69b4.svg?style=flat-square">
  </a>
  <a href="https://github.com/storybooks/storybook" target="_blank">
    <img src="https://raw.githubusercontent.com/storybooks/brand/master/badge/badge-storybook.svg">
  </a>
</p>

> Helping you on your journey to EdgeTX

- [Use it online](https://buddy.edgetx.org/)
- [Download the App](https://github.com/EdgeTX/buddy/releases/tag/latest)

## Development

### Prerequisites

This application uses `node-usb` when running in electron. In order to compile the bindings
some build libraries are required depending on platform. For MacOS and Windows, these should
already be built in.

Linux

```bash
$ sudo apt-get install build-essential libudev-dev
```

This software is designed to run on `node@24` (see [`.node-version`](./.node-version)) which can be installed with [`Fast Node Manager`](https://github.com/Schniz/fnm)

### Devcontainer

This repository includes a devcontainer configuration that is intended to work from scratch.

- Node.js version is sourced from [`.node-version`](./.node-version)
- Container base image targets Ubuntu 22.04 to align with CI environments
- Linux build prerequisites are installed in the container image (`build-essential`, `libudev-dev`, `python3`)
- Corepack is enabled in the image build, and `yarn install` runs automatically on first container create
- Husky pre-commit hooks are installed during dependency install and checked on container start

Default devcontainer setup is intentionally focused on lint/test/compile/commit workflows. e2e runtime dependencies (for example xvfb/playwright browsers) are not preinstalled by default.

### Commands

Enable the yarn package manager via Corepack. The Yarn release itself is committed in `.yarn/releases`, so the version always matches the project.

```bash
# Corepack ships with Node.js 24; on Node.js 25+ install it first
$ npm install -g corepack

$ corepack enable
```

Install deps

```bash
$ yarn
```

Developing

```bash
# Start electron and web environments in watch mode
$ yarn start

# Start web environment only
$ yarn start:web

# Storybook component environment
$ yarn storybook
```

Building

```bash
# Build and pack electron app (outputs renderer assets too)
$ yarn build

# Compile only web environment
$ yarn compile:web:production
```

Run tests

```bash
$ yarn test
```

Run e2e tests - requires web or app to be built

```bash
# Web app tests
$ yarn e2e:web
# Electron app tests
$ yarn e2e:app
```

Lint

```bash
$ yarn lint:all

# Or yarn lint <file>
```

Format (this codebase has enforced formatting with prettier)

```bash
$ yarn fmt
```

Extract new translation strings

```bash
$ yarn extract-locales
```

### Translations

Translation strings are stored in the [`./locales`](./locales/) directory.
To contribute a language which doesn't already exist:

1. Add the ISO code to the [`./locales/languages.json`](./locales/languages.json)
1. Extract the strings to the new language files (`yarn extract-locales`)
1. Translate the strings for their equivilent meanings

The namespaces (common, flashing, etc), provide some context for what the strings relate to

### Structure

The application is split into different contexts

- **Main**: Electron Main Process - initialising the electron application, runs the backend when running in electron. Runs in a Node.JS context
- **Renderer**: React Web Application - Runs in browser or electron renderer process. Shows different UI depending on context.
- **Shared**: Multi-Context code - Designed to run in any environment. Imported by both `Main` or `Renderer`
- **Webworker**: WebWorker Context - `.bootstap` files start-up `.worker` files. Code designed only to run in WebWorker contexts.

### Communication

This application makes use of [`GraphQL`](https://graphql.org/) to request data across process boundary. Meaning that the `renderer` process
is always entirely separated from the GraphQL execution environment.

[`shared/bus-link`](src/shared/bus-link) (based on [Apollo Bus Link](https://github.com/freshollie/apollo-bus-link)) is used to facilitate the communication between the GraphQL execution process
in Electron or Webworker environments.

<p align="center">
  <img height="200" src="https://github.com/freshollie/apollo-bus-link/raw/main/.github/media/electron.png" alt="Electron architecture">
  <img height="200" src="https://github.com/freshollie/apollo-bus-link/raw/main/.github/media/webworker.png" alt="Webworker architecture">
</p>

#### Exceptions

Within WebWorker contexts, there are some browser functions which cannot be invoked within WebWorker contexts
and so have to be invoked in the main process. In order to keep things in Electron and Web processes similar
a set of [Cross Boundary Communication](src/webworker/crossboundary) functions have been defined.

## Acknowledgements

A massive thank you to the software which makes all of this possible. Specifically:

- [Flipper Devices](https://flipperzero.one/) for their opensource [DFU library](https://github.com/flipperdevices/webdfu) which runs on [Web USB](https://wicg.github.io/webusb/)
- [Rob Moran](https://github.com/thegecko) for their work on [`node-usb`](https://github.com/node-usb/node-usb) to support WebUSB within Node environments
- [Jimmy Wärting](https://github.com/jimmywarting) for creating a [pollyfill](https://github.com/jimmywarting/native-file-system-adapter) of web filesystem API for Node environments

## Screenshots

<img height="400" src=".github/media/flashing.png" alt="Screenshot of flashing">
