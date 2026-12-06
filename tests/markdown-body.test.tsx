import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { MarkdownBody, parseMarkdown, renderInline } from "@/components/editor/markdown-body";

describe("parseMarkdown", () => {
  it("separates headings, lists, quotes and fenced code", () => {
    const blocks = parseMarkdown(
      ["## Shipped", "", "- first", "- second", "", "> note", "", "```ts", "const a = 1", "```"].join(
        "\n",
      ),
    );

    expect(blocks.map((block) => block.kind)).toEqual([
      "heading",
      "list",
      "quote",
      "code",
    ]);
    const list = blocks[1];
    expect(list.kind === "list" && list.ordered).toBe(false);
    expect(list.kind === "list" ? list.items : []).toEqual(["first", "second"]);
    const code = blocks[3];
    expect(code.kind === "code" ? code.language : "").toBe("ts");
    expect(code.kind === "code" ? code.lines : []).toEqual(["const a = 1"]);
  });

  it("keeps consecutive paragraph lines in one block", () => {
    const blocks = parseMarkdown("line one\nline two\n\nline three");
    expect(blocks).toHaveLength(2);
    expect(blocks[0].kind === "paragraph" ? blocks[0].text : "").toBe("line one line two");
  });
});

describe("MarkdownBody", () => {
  it("renders headings as h2/h3 without leaking a page h1", () => {
    render(<MarkdownBody source={"# top\n### deep"} />);
    expect(screen.getByText("top").tagName).toBe("H2");
    expect(screen.getByText("deep").tagName).toBe("H4");
  });

  it("renders inline emphasis and inline code", () => {
    const { container } = render(
      <p>
        {renderInline("a **bold** word, an *italic* one and `some code`")}
      </p>,
    );
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("italic");
    expect(container.querySelector("code")?.textContent).toBe("some code");
  });

  it("keeps safe links and images", () => {
    const { container } = render(
      <MarkdownBody source={"[docs](https://example.com/a)\n\n![shot](/uploads/shot.png)"} />,
    );
    const anchor = container.querySelector("a");
    expect(anchor?.getAttribute("href")).toBe("https://example.com/a");
    expect(anchor?.textContent).toBe("docs");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/uploads/shot.png");
  });

  const unsafeLinks: Array<[string, string]> = [
    ["javascript:", "[run](javascript:alert(1))"],
    ["data:", "[run](data:text/html,hi)"],
    ["uppercase javascript:", "[run](JavaScript:alert(1))"],
  ];
  for (const [label, source] of unsafeLinks) {
    it(`drops a ${label} link and leaves it as inert text`, () => {
      const { container } = render(<MarkdownBody source={source} />);
      expect(container.querySelector("a")).toBeNull();
      expect(container.querySelector("script")).toBeNull();
      expect(container.textContent).toContain("run");
    });
  }

  it("never turns stored markup into live nodes", () => {
    const { container } = render(
      <MarkdownBody
        source={['<img src=x onerror="alert(1)">', "<script>alert(1)</script>"].join("\n\n")}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
  });

  it("refuses a javascript: image src", () => {
    const { container } = render(<MarkdownBody source={"![x](javascript:alert(1))"} />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("keeps fence contents verbatim instead of executing them", () => {
    const { container } = render(
      <MarkdownBody source={"```\n<script>alert(1)</script>\n```"} />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("code")?.textContent).toBe("<script>alert(1)</script>");
  });

  it("renders an empty body without throwing", () => {
    const { container } = render(<MarkdownBody source={undefined as unknown as string} />);
    expect(container.textContent).toBe("");
  });
});
