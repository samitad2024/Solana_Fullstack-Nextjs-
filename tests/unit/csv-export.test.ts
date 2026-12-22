import { describe, expect, it } from 'vitest';
import { buildCsvContent, sanitizeCsvCell } from '@/lib/export/csv';

describe('CSV Formula-Injection Guard (BE-15-18 / FE-8-09)', () => {
  it('prefixes dangerous formula characters with a single quote and includes UTF-8 BOM', () => {
    expect(sanitizeCsvCell("=cmd|'/c calc'!A1")).toBe(`"'=cmd|'/c calc'!A1"`);
    expect(sanitizeCsvCell('+123')).toBe(`"'+123"`);
    expect(sanitizeCsvCell('-123')).toBe(`"'-123"`);
    expect(sanitizeCsvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell('Abebe Kebede')).toBe(`"Abebe Kebede"`);

    const csv = buildCsvContent(['Name'], [["=cmd|'/c calc'!A1"]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });
});

