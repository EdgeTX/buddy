import favicons from "favicons";
import type { Plugin } from "vite";

/** Makes the favicons and web app icons from one image, for builds only */
const faviconsPlugin = (source: string, appName: string): Plugin => {
  let html: string[] = [];

  return {
    name: "buddy-favicons",
    apply: "build",
    async buildStart() {
      const icons = await favicons(source, {
        path: "assets",
        appName,
        icons: { appleStartup: false, windows: false, yandex: false },
      });
      // The desktop app opens the page from disk, so these must be relative
      html = icons.html.map((tag) => tag.replace('="/assets', '="./assets'));
      [...icons.images, ...icons.files].forEach(({ name, contents }) => {
        this.emitFile({
          type: "asset",
          fileName: `assets/${name}`,
          source: contents,
        });
      });
    },
    transformIndexHtml: (page) =>
      page.replace("</head>", `${html.join("\n")}\n</head>`),
  };
};

export default faviconsPlugin;
