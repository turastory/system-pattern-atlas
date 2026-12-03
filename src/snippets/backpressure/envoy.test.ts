import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/backpressure/envoy.yaml?raw";

/*
 * Envoy itself loads this file in research/verify/backpressure/run.sh (envoy --mode validate,
 * envoyproxy/envoy:v1.36.4). This test keeps the limits consistent with each other.
 * Fields and ranges: Listener.per_connection_buffer_limit_bytes,
 * Cluster.per_connection_buffer_limit_bytes and Http2ProtocolOptions in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/core/v3/protocol.proto
 * (read 2026-12-03).
 */

interface Http2Options {
  initial_stream_window_size: number;
  initial_connection_window_size: number;
}

const doc = parse(config);
const listener = doc.static_resources.listeners[0];
const hcm = listener.filter_chains[0].filters[0].typed_config;
const cluster = doc.static_resources.clusters[0];
const downstream = hcm.http2_protocol_options as Http2Options;
const upstream = cluster.typed_extension_protocol_options[
  "envoy.extensions.upstreams.http.v3.HttpProtocolOptions"
].explicit_http_config.http2_protocol_options as Http2Options;

/** HTTP/2 window sizes Envoy accepts: 65535 (the HTTP/2 default) up to 2^31 - 1. */
const inWindowRange = (value: number) => value >= 65_535 && value <= 2 ** 31 - 1;

describe("backpressure envoy.yaml", () => {
  it("limits buffers on both sides of Envoy", () => {
    expect(listener.per_connection_buffer_limit_bytes).toBe(32_768);
    expect(cluster.per_connection_buffer_limit_bytes).toBe(32_768);
  });

  it("uses HTTP/2 windows in Envoy's allowed range, the connection window above the stream's", () => {
    for (const options of [downstream, upstream]) {
      expect(inWindowRange(options.initial_stream_window_size)).toBe(true);
      expect(inWindowRange(options.initial_connection_window_size)).toBe(true);
      expect(options.initial_connection_window_size).toBeGreaterThan(
        options.initial_stream_window_size,
      );
    }
  });

  it("sets the same windows towards clients and towards the api cluster", () => {
    expect(upstream).toEqual(downstream);
  });
});
