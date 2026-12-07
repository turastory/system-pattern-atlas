import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { FAKES, RECORDED } from "@/entities/pattern/catalog/solid/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/solid/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const list = (key: string) => (get(key) === "-" ? [] : (get(key) ?? "").split(","));
const byFake = (key: string) =>
  Object.fromEntries(list(key).map((item) => [item.split(":")[0], Number(item.split(":")[1])]));

describe("solid recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(get("date")).toBe(RECORDED.date);
    expect(get("go")).toBe(RECORDED.go);
    expect(get("golangci_lint")).toBe(RECORDED.golangciLint);
  });

  it("copies the two change requests and the reruns", () => {
    for (const change of ["format", "tax"] as const) {
      const c = RECORDED.srp[change];
      expect(get(`srp_${change}_tests_pass`)).toBe("ok");
      expect(list(`srp_${change}_mixed_files_edited`)).toEqual(c.mixedFiles);
      expect(list(`srp_${change}_split_files_edited`)).toEqual(c.splitFiles);
      expect(get(`srp_${change}_mixed_tests_rerun`)).toBe(`${c.mixedRerun}/${RECORDED.srp.tests}`);
      expect(get(`srp_${change}_split_tests_rerun`)).toBe(`${c.splitRerun}/${RECORDED.srp.tests}`);
    }
  });

  it("copies the new format", () => {
    for (const shape of ["switch", "registry"] as const) {
      const o = RECORDED.ocp[shape];
      expect(list(`ocp_${shape}_files_before`)).toEqual(o.before);
      expect(list(`ocp_${shape}_files_edited`)).toEqual(o.edited);
      expect(list(`ocp_${shape}_files_added`)).toEqual(o.added);
      expect(get(`ocp_${shape}_tests`)).toBe("ok");
    }
    expect(Number(get("ocp_switch_cases_added"))).toBe(RECORDED.ocp.switchCasesAdded);
  });

  it("copies the store contract and the sessions caller", () => {
    const { lsp } = RECORDED;
    expect(get("lsp_map_contract_passed")).toBe(`${lsp.mapPassed}/${lsp.checks}`);
    expect(get("lsp_bounded_contract_passed")).toBe(`${lsp.boundedPassed}/${lsp.checks}`);
    expect(list("lsp_bounded_contract_failed")).toEqual(lsp.boundedFailed);
    expect(Number(get("lsp_users"))).toBe(lsp.users);
    expect(Number(get("lsp_bounded_cap"))).toBe(lsp.boundedCap);
    expect(Number(get("lsp_map_logged_in"))).toBe(lsp.mapLoggedIn);
    expect(Number(get("lsp_bounded_logged_in"))).toBe(lsp.boundedLoggedIn);
  });

  it("copies the fakes and the new storage method", () => {
    const { isp } = RECORDED;
    expect(Number(get("isp_fat_storage_methods"))).toBe(isp.storageMethods);
    for (const shape of ["fat", "split"] as const) {
      expect(byFake(`isp_${shape}_methods_by_fake`)).toEqual(isp[shape].methods);
      expect(byFake(`isp_${shape}_stubs_by_fake`)).toEqual(isp[shape].stubs);
      expect(Number(get(`isp_${shape}_fake_methods`))).toBe(isp[shape].total);
      expect(Number(get(`isp_${shape}_unused_stubs`))).toBe(isp[shape].unusedStubs);
      expect(Number(get(`isp_${shape}_interfaces`))).toBe(isp[shape].interfaces);
    }
    expect(FAKES.reduce((sum, fake) => sum + isp.fat.methods[fake], 0)).toBe(isp.fat.total);
    expect(get("isp_compact_fat_test")).toBe("build failed");
    expect(Number(get("isp_compact_fat_broken_fakes"))).toBe(isp.compactFatBrokenFakes);
    expect(get("isp_compact_split_test")).toBe("ok");
    expect(Number(get("isp_compact_split_broken_fakes"))).toBe(isp.compactSplitBrokenFakes);
  });

  it("copies what the billing policy pulls in", () => {
    const { dip } = RECORDED;
    expect(Number(get("dip_direct_deps"))).toBe(dip.directDeps);
    expect(Number(get("dip_inverted_deps"))).toBe(dip.invertedDeps);
    expect(get("dip_direct_has_net_smtp")).toBe(dip.directHasNetSmtp ? "yes" : "no");
    expect(get("dip_inverted_has_net_smtp")).toBe(dip.invertedHasNetSmtp ? "yes" : "no");
    expect(get("dip_direct_send_without_smtp")).toBe(dip.directSendWithoutSmtp);
    expect(get("dip_inverted_test")).toBe("ok");
    expect(get("dip_inverted_imports")).toBe("fmt,time");
    expect(get("dip_inverted_adapter_imports")).toContain("example.com/solid/dip/inverted/billing");
  });

  it("copies the lint run", () => {
    expect(Number(get("lint_issues"))).toBe(RECORDED.lint.issues);
    expect(get("lint_interfacebloat")).toContain(
      `more than ${RECORDED.lint.max} methods: ${RECORDED.lint.interfacebloat}`,
    );
  });
});
