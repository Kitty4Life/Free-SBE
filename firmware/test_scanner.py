"""Offline tests for rtl_power parsing (no SDR required)."""

from scanner import merge_splatter, parse_rtl_power_csv


def test_parse_and_merge():
    # Minimal rtl_power-style line: low 851e6, step 12.5k, flat floor + one spike
    floor = "-50.0"
    spike = "-30.0"
    powers = ",".join([floor] * 10 + [spike] + [floor] * 10)
    line = f"date,time,851000000,851250000,12500,100,{powers}"
    hits = parse_rtl_power_csv(line, "test", 1.0, 12500)
    assert hits
    peak = max(hits, key=lambda h: h.snr_db)
    assert peak.snr_db >= 18
    merged = merge_splatter([peak], 12500)
    assert len(merged) == 1


if __name__ == "__main__":
    test_parse_and_merge()
    print("ok")