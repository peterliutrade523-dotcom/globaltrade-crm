onSave,
}) {
  const [digits, setDigits] = useState(codeRules?.digits || 4);
  const [defaultCode, setDefaultCode] = useState(codeRules?.defaultCode || 'GL');
  const [countryFilter, setCountryFilter] = useState('');

  const allocatedCount = useMemo(
    () => getAllAllocatedCodes(customers, usedCodesHistory).size,
    [customers, usedCodesHistory]
  );

  const filteredCountries = useMemo(() => {
    const q = countryFilter.trim().toLowerCase();
    const list = codeRules?.countries || [];
    if (!q) return list.slice(0, 40);
    return list.filter(
      (item) =>
        String(item.country || '').toLowerCase().includes(q) ||
        String(item.code || '').toLowerCase().includes(q)
    );
  }, [codeRules, countryFilter]);

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain my-auto p-4 sm:p-6 space-y-4 text-xs"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">国家 / 地区客户编号规则</h3>
            <p className="text-stone-500 mt-0.5">
              已分配永久编号：{allocatedCount} 个（编号顺延，删除客户后不会回收复用）
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-stone-700 mb-1">流水号位数</label>
            <input
              type="number"
              min={2}
              max={8}
              disabled={!isAdmin}
              value={digits}
              onChange={(e) => setDigits(Math.max(2, Math.min(8, Number(e.target.value) || 4)))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">未匹配国家默认前缀</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={defaultCode}
              onChange={(e) => setDefaultCode(sanitizeCountryCode(e.target.value, 'GL'))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100 font-mono"
            />
          </div>
        </div>

        <div>
          <input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            placeholder="搜索国家或代码（如 越南、VN、沙特、SA）..."
            className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-stone-50/70"
          />
        </div>

        <div className="max-h-56 overflow-y-auto border border-stone-200/80 rounded-xl divide-y divide-stone-100">
          {filteredCountries.map((item) => (
            <div key={item.id} className="px-3 py-2 flex items-center justify-between">
              <span className="font-medium text-stone-800">{item.country}</span>
              <span className="font-mono text-stone-600">
                {formatCustomerCode(item.code, item.nextSeq, digits)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100"
          >
            关闭
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSave({ ...codeRules, digits, defaultCode })}
              className="px-4 py-1.5 rounded-xl bg-stone-800 text-white font-semibold hover:bg-stone-900"
            >
              保存规则
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ForeignTradeCRM;