
export function normalizeUsEligible(val) {
    if (typeof val === 'boolean') return val ? 'yes' : 'no';
    if (typeof val === 'string') {
        const v = val.trim().toLowerCase();
        if (v === 'yes' || v === 'true' || v === '1') return 'yes';
        if (v === 'no' || v === 'false' || v === '0') return 'no';
    }
    return 'unknown';
}