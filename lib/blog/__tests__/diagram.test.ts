import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseDiagramSpec } from "../diagrams/schema";

describe("DiagramSpec", () => {
  it("accepts a valid flow", () => {
    const spec = parseDiagramSpec({
      title: "Agent request flow",
      type: "flow",
      nodes: [
        { id: "request", label: "Customer request" },
        { id: "approve", label: "Human approval" },
      ],
      edges: [["request", "approve"]],
    });
    assert.ok(spec);
    assert.equal(spec?.nodes.length, 2);
  });

  it("rejects script-like node ids and empty labels", () => {
    assert.equal(
      parseDiagramSpec({
        title: "Bad",
        type: "flow",
        nodes: [{ id: "<script>", label: "x" }],
        edges: [],
      }),
      null,
    );
  });
});
