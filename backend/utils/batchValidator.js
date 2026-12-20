function validateBatchPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const { batchId, sourceNode, updates } = body;

  if (typeof batchId !== 'string' || batchId.trim().length < 3 || batchId.trim().length > 64) {
    return { valid: false, error: 'batchId must be a string between 3 and 64 characters.' };
  }

  if (typeof sourceNode !== 'string' || sourceNode.trim().length < 2 || sourceNode.trim().length > 64) {
    return { valid: false, error: 'sourceNode must be a string between 2 and 64 characters.' };
  }

  if (!Array.isArray(updates) || updates.length === 0) {
    return { valid: false, error: 'updates must be a non-empty array.' };
  }

  if (updates.length > 500) {
    return { valid: false, error: 'Batch size cannot exceed 500 items.' };
  }

  const normalizedUpdates = [];
  for (let i = 0; i < updates.length; i += 1) {
    const entry = updates[i];
    const itemId = Number(entry?.itemId);
    const deltaQuantity = Number(entry?.deltaQuantity);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      return { valid: false, error: `Invalid itemId at index ${i}.` };
    }
    if (!Number.isInteger(deltaQuantity) || deltaQuantity === 0) {
      return { valid: false, error: `deltaQuantity must be a non-zero integer at index ${i}.` };
    }

    normalizedUpdates.push({ itemId, deltaQuantity });
  }

  return {
    valid: true,
    data: {
      batchId: batchId.trim(),
      sourceNode: sourceNode.trim(),
      updates: normalizedUpdates
    }
  };
}

module.exports = {
  validateBatchPayload
};
