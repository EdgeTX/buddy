import React from "react";

// Both values are set at build time by webpack (see webpack/renderer.config.js)
const AppVersion: React.FC = () => {
  const version = process.env.BUDDY_VERSION;
  const commit = process.env.BUDDY_COMMIT;

  if (!version) {
    return null;
  }

  return (
    <span>
      v{version}
      {commit && (
        <>
          {" "}
          (
          <a
            target="_blank"
            href={`https://github.com/EdgeTX/buddy/commit/${commit}`}
            rel="noreferrer"
          >
            {commit.slice(0, 7)}
          </a>
          )
        </>
      )}
    </span>
  );
};

export default AppVersion;
