import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
it("permits publication from main after successful validation", () => {
  const workflow = readFileSync(".github/workflows/windows.yml", "utf8");
  const release = workflow.slice(
    workflow.indexOf("      - name: Publish immutable"),
  );
  expect(release).toContain(
    "github.event_name == 'workflow_dispatch' && inputs.publish_release",
  );
  expect(workflow).toContain("needs: visual");
  expect(workflow).toContain("uses: ./.github/workflows/visual.yml");
  const visual = readFileSync(".github/workflows/visual.yml", "utf8");
  expect(visual).toContain("npm run test:render -- final");
  expect(visual).toContain("compare-render-hashes.mjs");
  expect(release).not.toContain("head_commit");
  expect(release).not.toContain("continue-on-error");
  expect(release).toContain("github.ref == 'refs/heads/main'");
  expect(release).toContain("git ls-remote --exit-code --tags");
  expect(release.indexOf("Public release checksum mismatch")).toBeLessThan(
    release.indexOf("git push origin HEAD:main"),
  );
  expect(workflow.indexOf("Upload versioned Windows portable")).toBeLessThan(
    workflow.indexOf("Publish immutable"),
  );
});
