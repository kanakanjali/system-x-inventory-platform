const { validateBatchPayload } = require('../../utils/batchValidator');

describe('validateBatchPayload Unit Tests', () => {
  test('accepts valid batch payload and trims strings', () => {
    const result = validateBatchPayload({
      batchId: '  BATCH-001  ',
      sourceNode: ' ZONE-A ',
      updates: [{ itemId: 1, deltaQuantity: 10 }, { itemId: 2, deltaQuantity: -3 }]
    });

    expect(result).toEqual({
      valid: true,
      data: {
        batchId: 'BATCH-001',
        sourceNode: 'ZONE-A',
        updates: [
          { itemId: 1, deltaQuantity: 10 },
          { itemId: 2, deltaQuantity: -3 }
        ]
      }
    });
  });

  test('rejects non-object body', () => {
    expect(validateBatchPayload(null).valid).toBe(false);
  });

  test('rejects invalid batchId or sourceNode', () => {
    expect(validateBatchPayload({ batchId: 'ab', sourceNode: 'Z1', updates: [{ itemId: 1, deltaQuantity: 1 }] }).valid).toBe(false);
    expect(validateBatchPayload({ batchId: 'BATCH-1', sourceNode: 'Z', updates: [{ itemId: 1, deltaQuantity: 1 }] }).valid).toBe(false);
  });

  test('rejects empty or oversized updates array', () => {
    expect(validateBatchPayload({ batchId: 'BATCH-1', sourceNode: 'Z1', updates: [] }).valid).toBe(false);
    const oversized = Array.from({ length: 501 }, (_, i) => ({ itemId: i + 1, deltaQuantity: 1 }));
    expect(validateBatchPayload({ batchId: 'BATCH-1', sourceNode: 'Z1', updates: oversized }).valid).toBe(false);
  });

  test('rejects invalid itemId or zero deltaQuantity', () => {
    expect(validateBatchPayload({ batchId: 'BATCH-1', sourceNode: 'Z1', updates: [{ itemId: 0, deltaQuantity: 5 }] }).valid).toBe(false);
    expect(validateBatchPayload({ batchId: 'BATCH-1', sourceNode: 'Z1', updates: [{ itemId: 1, deltaQuantity: 0 }] }).valid).toBe(false);
  });
});
