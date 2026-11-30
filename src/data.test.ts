import { describe, expect, it } from "vitest";
import {
  calculateCustomerMetrics,
  calculateMetrics,
  calculateTrafficMetrics,
  recordsForScenario,
  standardConnections,
  trafficVolumeRecords,
} from "./data";

describe("connection and traffic calculations", () => {
  it("calculates the standard organizational baseline", () => {
    expect(calculateMetrics(standardConnections)).toMatchObject({
      total: 12,
      mlkem: 8,
      classical: 4,
      activeClassical: 4,
    });
    expect(calculateMetrics(standardConnections).coverage).toBeCloseTo(66.6667, 3);
  });

  it("calculates the standard customer baseline", () => {
    expect(calculateCustomerMetrics(standardConnections)).toMatchObject({
      total: 5,
      mlkem: 3,
      classical: 2,
      coverage: 60,
    });
  });

  it("calculates customer traffic and data-class exposure", () => {
    const customer = standardConnections.filter(
      (record) => record.customerScope === "The Organization",
    );
    const result = calculateTrafficMetrics(customer);
    expect(result).toMatchObject({ totalVolume: 300, classicalVolume: 60, classicalShare: 20 });
    expect(result.byClass).toEqual([
      {
        dataClass: "Personal data",
        total: 100,
        potentiallyExposed: 40,
        percentage: 40,
      },
      {
        dataClass: "Operational data",
        total: 200,
        potentiallyExposed: 20,
        percentage: 10,
      },
    ]);
  });

  it("returns unavailable percentages for empty data", () => {
    expect(calculateMetrics([])).toMatchObject({ total: 0, coverage: null });
    expect(calculateTrafficMetrics([])).toMatchObject({
      totalVolume: 0,
      classicalVolume: 0,
      classicalShare: null,
    });
  });

  it("does not include volume rows for missing connections", () => {
    const result = calculateTrafficMetrics([standardConnections[0]]);
    expect(result.totalVolume).toBe(80);
    expect(result.classicalVolume).toBe(0);
  });

  it("does not silently deduplicate conflicting traffic volume records", () => {
    expect(calculateMetrics([...standardConnections, standardConnections[0]]).total).toBe(12);
    const customer = standardConnections.filter(
      (record) => record.customerScope === "The Organization",
    );
    const result = calculateTrafficMetrics(customer, [
      ...trafficVolumeRecords,
      trafficVolumeRecords[0],
    ]);
    expect(result.complete).toBe(false);
    expect(result.classicalShare).toBeNull();
    expect(result.duplicateRecordKeys).toHaveLength(1);
  });

  it("withholds exposure percentages for invalid or incomplete traffic evidence", () => {
    const customer = standardConnections.filter(
      (record) => record.customerScope === "The Organization",
    );
    const negative = trafficVolumeRecords.map((record, index) =>
      index === 0 ? { ...record, transferredVolume: -1 } : record,
    );
    const nonFinite = trafficVolumeRecords.map((record, index) =>
      index === 0 ? { ...record, transferredVolume: Number.NaN } : record,
    );
    const wrongUnit = trafficVolumeRecords.map((record, index) =>
      index === 0 ? { ...record, volumeUnit: "MB" } : record,
    );
    const missingClass = trafficVolumeRecords.filter(
      (record) => !(record.connectionId === "CN-001" && record.dataClass === "Personal data"),
    );
    for (const records of [negative, nonFinite, wrongUnit, missingClass]) {
      const result = calculateTrafficMetrics(customer, records);
      expect(result.complete).toBe(false);
      expect(result.classicalShare).toBeNull();
      expect(result.byClass.every((item) => item.percentage === null)).toBe(true);
    }
  });

  it("preserves the alternative migration scenario totals", () => {
    expect(calculateMetrics(recordsForScenario("all-mlkem"))).toMatchObject({
      total: 12,
      mlkem: 12,
      classical: 0,
      coverage: 100,
    });
    expect(calculateMetrics(recordsForScenario("all-classical"))).toMatchObject({
      total: 12,
      mlkem: 0,
      classical: 12,
      coverage: 0,
    });
  });
});
