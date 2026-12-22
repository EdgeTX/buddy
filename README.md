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

Buddy looks after the software side of your EdgeTX radio, from your browser or as a desktop app:

- Flash EdgeTX firmware
- Set up and update the contents of the SD card
- Back up and restore your models

<img height="400" src=".github/media/flashing.png" alt="Screenshot of flashing">

## Contributing

Help is welcome, and not only with code: you can also [translate Buddy](./CONTRIBUTING.md#translations) into your language. See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to set up, build and test the project.

## Acknowledgements

A massive thank you to the software which makes all of this possible. Specifically:

- [Flipper Devices](https://flipperzero.one/) for their opensource [DFU library](https://github.com/flipperdevices/webdfu) which runs on [Web USB](https://wicg.github.io/webusb/)
- [Rob Moran](https://github.com/thegecko) for their work on [`node-usb`](https://github.com/node-usb/node-usb) to support WebUSB within Node environments
- [Jimmy Wärting](https://github.com/jimmywarting) for creating a [polyfill](https://github.com/jimmywarting/native-file-system-adapter) of web filesystem API for Node environments
