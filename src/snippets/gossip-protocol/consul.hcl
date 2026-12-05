# Consul agent: LAN gossip settings (memberlist underneath). These are Consul's defaults, written
# out so each one can be read next to SWIM. Consul's docs say the defaults suit almost all
# deployments and that tuning them improperly can make Consul fail in unexpected ways.
datacenter = "dc1"
data_dir   = "/consul/data"

gossip_lan {
  # Random members each gossip round sends to, and how often a round runs.
  gossip_nodes    = 3
  gossip_interval = "200ms"

  # One random member is probed per probe_interval; no ack within probe_timeout starts the
  # indirect probes through other members.
  probe_interval = "1s"
  probe_timeout  = "500ms"

  # Each message is retransmitted retransmit_mult * ceil(log10(n + 1)) times.
  retransmit_mult = 4

  # A suspect stays suspect for at least suspicion_mult * max(1, log10(n)) * probe_interval
  # before it is declared dead, so it has time to refute (memberlist starts the timer longer and
  # shortens it as other members confirm the suspicion).
  suspicion_mult = 4
}
