import { describe, expect, it } from "vitest";
import type { Folder } from "@/types/models";
import { buildTrail, collectSubtree, parseVaultSort, parseVaultView } from "@/lib/data/vault";

function folder(id: string, parentId: string | null, name = id): Folder {
  return {
    id,
    ownerId: "uid-1",
    name,
    parentId,
    description: "",
    accent: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function byMap(...folders: Folder[]) {
  return new Map(folders.map((entry) => [entry.id, entry]));
}

describe("vault query parsing", () => {
  it("falls back to the default view and sort for unknown values", () => {
    expect(parseVaultView(undefined)).toBe("all");
    expect(parseVaultView("bogus")).toBe("all");
    expect(parseVaultView(["favorites"])).toBe("all");
    expect(parseVaultView("archived")).toBe("archived");
    expect(parseVaultSort(undefined)).toBe("name");
    expect(parseVaultSort("../../etc")).toBe("name");
    expect(parseVaultSort("largest")).toBe("largest");
  });
});

describe("buildTrail", () => {
  it("orders ancestors parent-first", () => {
    const map = byMap(folder("a", null), folder("b", "a"), folder("c", "b"));
    expect(buildTrail("c", map).map((entry) => entry.id)).toEqual(["a", "b", "c"]);
  });

  it("stops on a folder pointing at itself", () => {
    const map = byMap(folder("loop", "loop"));
    expect(buildTrail("loop", map).map((entry) => entry.id)).toEqual(["loop"]);
  });

  it("stops on a two-folder cycle instead of hanging", () => {
    const map = byMap(folder("x", "y"), folder("y", "x"));
    const trail = buildTrail("x", map);
    expect(trail.length).toBeLessThanOrEqual(2);
    expect(new Set(trail.map((entry) => entry.id)).size).toBe(trail.length);
  });

  it("tolerates a missing parent document", () => {
    const map = byMap(folder("child", "ghost"));
    expect(buildTrail("child", map).map((entry) => entry.id)).toEqual(["child"]);
  });

  it("returns nothing for the root", () => {
    expect(buildTrail(null, byMap(folder("a", null)))).toEqual([]);
  });
});

describe("collectSubtree", () => {
  const folders = [
    folder("root", null),
    folder("a", "root"),
    folder("b", "a"),
    folder("c", "b"),
    folder("other", null),
  ];

  it("includes the folder itself and every descendant", () => {
    const { folders: picked } = collectSubtree("a", folders, []);
    expect(picked.map((entry) => entry.id).sort()).toEqual(["a", "b", "c"]);
  });

  it("only gathers files that live inside the subtree", () => {
    const files = [
      { id: "f1", folderId: "b" },
      { id: "f2", folderId: "other" },
      { id: "f3", folderId: null },
    ] as never[];
    const { files: picked } = collectSubtree("root", folders, files);
    expect(picked.map((file) => file.id)).toEqual(["f1"]);
  });

  it("terminates when the stored parent links form a cycle", () => {
    const cyclic = [folder("p", "q"), folder("q", "p")];
    const { folders: picked } = collectSubtree("p", cyclic, []);
    expect(picked.map((entry) => entry.id).sort()).toEqual(["p", "q"]);
  });
});
