# Contributing to EdgeTX Buddy

This guide covers setting up, building and testing Buddy, translating it, and how the code is organised.

## Prerequisites

This application uses `node-usb` when running in electron. In order to compile the bindings
some build libraries are required depending on platform. For MacOS and Windows, these should
already be built in.

Linux

```bash
$ sudo apt-get install build-essential libudev-dev
```

This software is designed to run on `node@24` (see [`.node-version`](./.node-version)) which can be installed with [`Fast Node Manager`](https://github.com/Schniz/fnm)

## Devcontainer

This repository includes a devcontainer configuration that is intended to work from scratch.

- Node.js version is sourced from [`.node-version`](./.node-version)
- Container base image targets Ubuntu 22.04 to align with CI environments
- Linux build prerequisites are installed in the container image (`build-essential`, `libudev-dev`, `python3`)
- Corepack is enabled in the image build, and `yarn install` runs automatically on first container create
- Husky pre-commit hooks are installed during dependency install and checked on container start

Default devcontainer setup is intentionally focused on lint/test/compile/commit workflows. e2e runtime dependencies (for example xvfb/playwright browsers) are not preinstalled by default.

## Commands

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

Run the web e2e tests

```bash
# First time only
$ yarn playwright install

# The tests use the compiled web app
$ yarn compile:web:production
$ yarn e2e:web
```

Run the Electron e2e tests

```bash
# The tests use the packaged app, so compile and package it first
$ yarn compile:production
$ yarn electron-builder --dir
$ yarn e2e:app

# Or skip the packaging, and test the compiled app directly
$ yarn e2e:app:dev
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

## Translations

Translation strings are stored in the [`./locales`](./locales/) directory.
To contribute a language which doesn't already exist:

1. Add the ISO code to the [`./locales/languages.json`](./locales/languages.json)
1. Extract the strings to the new language files (`yarn extract-locales`)
1. Translate the strings for their equivalent meanings

The namespaces (common, flashing, etc), provide some context for what the strings relate to

## Structure

The application is split into different contexts

- **Main**: Electron Main Process - initialising the electron application, runs the backend when running in electron. Runs in a Node.JS context
- **Renderer**: React Web Application - Runs in browser or electron renderer process. Shows different UI depending on context.
- **Shared**: Multi-Context code - Designed to run in any environment. Imported by both `Main` or `Renderer`
- **Webworker**: WebWorker Context - `.bootstrap` files start-up `.worker` files. Code designed only to run in WebWorker contexts.

## Communication

This application makes use of [`GraphQL`](https://graphql.org/) to request data across process boundary. Meaning that the `renderer` process
is always entirely separated from the GraphQL execution environment.

[`shared/bus-link`](src/shared/bus-link) (based on [Apollo Bus Link](https://github.com/freshollie/apollo-bus-link)) is used to facilitate the communication between the GraphQL execution process
in Electron or Webworker environments.

In Electron, the GraphQL backend runs in the main process:

```mermaid
flowchart LR
  subgraph app [Electron app]
    subgraph renderer [Renderer process]
      busLink[Bus link]
    end
    subgraph main [Main process]
      busBackend[Bus backend]
    end
    busLink <-. Electron IPC .-> busBackend
  end
```

In the browser, it runs in a web worker:

```mermaid
flowchart LR
  subgraph browser [Browser]
    subgraph page [Page]
      busLink[Bus link]
    end
    subgraph worker [Web worker]
      busBackend[Bus backend]
    end
    busLink <-. Worker messages .-> busBackend
  end
```

### Exceptions

Within WebWorker contexts, there are some browser functions which cannot be invoked within WebWorker contexts
and so have to be invoked in the main process. In order to keep things in Electron and Web processes similar
a set of [Cross Boundary Communication](src/webworker/crossboundary) functions have been defined.
