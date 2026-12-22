import dirTree from "directory-tree";

const sortTree = (tree: dirTree.DirectoryTree): void => {
  tree.children?.sort((a, b) => (a.name < b.name ? -1 : 1));
  tree.children?.forEach(sortTree);
};

export const directorySnapshot = (path: string): string => {
  const tree = dirTree(path, { normalizePath: true, attributes: ["size"] });
  tree.name = ".";
  sortTree(tree);

  const treeString = JSON.stringify(tree, undefined, 2);
  // normalizePath turns the tree's paths into forward slashes, so on Windows
  // the root also has to be replaced in that form ("C:/…" rather than "C:\…").
  return treeString
    .replaceAll(path.replaceAll("\\", "/"), ".")
    .replaceAll(path, ".");
};

export const waitForStageCompleted = async <
  T extends {
    stages: { [K in S]?: { completed: boolean; error?: string | null } | null };
  },
  S extends string
>(
  queue: AsyncIterator<T, any, undefined>,
  stage: S
): Promise<void> => {
  while (true) {
    const update = await queue.next();
    if (!update.done) {
      const job = update.value;
      if (job.stages[stage]?.completed) {
        return;
      }

      if (job.stages[stage]?.error) {
        throw new Error(job.stages[stage]?.error ?? "");
      }
    } else {
      return;
    }
  }
};
