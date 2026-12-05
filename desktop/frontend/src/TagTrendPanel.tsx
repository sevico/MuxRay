import { useEffect, useMemo, useState } from 'react';
import type { Controller, ViewState } from './controller';
import type { TagTrendPage, TagTrendPoint } from './protocol';
import { unsigned } from './numbers';
import { TREND_GAP_DEFAULT, TREND_ISSUE_PAGE_SIZE, TREND_PLOT, trendContext, trendDomain, trendGap, trendHitWidth, trendIssueNames, trendIssues, trendType, trendTypeNames, trendValue, trendX, trendY } from './tag-trends';
import type { TrendMetric, TrendType } from './tag-trends';
import { t } from './locale.ts';

const metricNames: Record<TrendMetric, string> = { dts: '原始 DTS', size: '载荷大小', delta: '同类型 DTS 差' };

export function TagTrendPanel({ view, controller, disabled, readDisabled, message }: {
  view: ViewState; controller: Controller; disabled: boolean; readDisabled: boolean; message: (code: string) => string;
}) {
  const [start, setStart] = useState('0');
  const metric = view.trendMetric;
  const type = view.trendType;
  const [gapDraft, setGapDraft] = useState(TREND_GAP_DEFAULT);
  const gap = view.trendGapThreshold;
  const [gapError, setGapError] = useState(false);
  const [issuePage, setIssuePage] = useState(0);
  const page = view.trendPage;
  useEffect(() => { setStart(view.trendStart); }, [view.trendStart]);
  useEffect(() => { setGapDraft(view.trendGapThreshold); }, [view.trendGapThreshold]);
  useEffect(() => { setIssuePage(0); }, [page, type, gap]);
  const points = useMemo(() => (page?.points ?? []).filter(point => type === 'all' || trendType(point) === type), [page, type]);
  const flagged = useMemo(() => points.map(point => ({ point, issues: trendIssues(point, BigInt(gap)) })).filter(item => item.issues.length), [points, gap]);
  const selected = page?.points.find(point => point.tagId === view.trendSelectedId);
  const issueStart = Math.min(issuePage * TREND_ISSUE_PAGE_SIZE, Math.max(0, Math.ceil(flagged.length / TREND_ISSUE_PAGE_SIZE) - 1) * TREND_ISSUE_PAGE_SIZE);
  const issueRows = flagged.slice(issueStart, issueStart + TREND_ISSUE_PAGE_SIZE);
  const busy = view.trendLoading;
  const sourcePartial = view.session?.scan && !view.session.scan.complete;
  const unknown = points.filter(point => point.context === 'budget_exhausted').length;
  return <section id="tag-trends" className="trend-panel" aria-label={t('Tag 趋势与异常定位')} aria-busy={busy}>
    <div className="trend-heading"><div><p className="eyebrow">{t('文件顺序 · 容器 TAG')}</p><h2>{t('趋势观察与异常定位')}</h2></div><div className="panel-heading-links">{view.timeSearchPage && <a href="#time-search">{t('返回时间戳检索 ↑')}</a>}<span className="trend-budget">{t('每窗 256 Tag · 按需查看')}</span></div></div>
    <form className="trend-window-form" onSubmit={event => { event.preventDefault(); controller.loadTagTrends(start); }}>
      <label htmlFor="trend-start">{t('窗口起始 Tag ID')}</label><input id="trend-start" inputMode="numeric" value={start} disabled={disabled} onChange={event => setStart(event.target.value)} />
      <button className="primary" disabled={disabled}>{page ? t('查看指定窗口') : t('查看趋势')}</button>
      {page && <div className="trend-window-buttons"><button type="button" disabled={disabled || busy || page.bounds.start === '0'} onClick={() => controller.pageTagTrends('first')}>{t('趋势首页')}</button><button type="button" disabled={disabled || busy || page.bounds.start === '0'} onClick={() => controller.pageTagTrends('previous')}>{t('上一趋势窗口')}</button><button type="button" disabled={disabled || busy || unsigned(page.bounds.next) >= unsigned(page.bounds.total)} onClick={() => controller.pageTagTrends('next')}>{t('下一趋势窗口')}</button></div>}
    </form>
    {view.trendError && <div className="request-error" role="alert"><span>{message(view.trendError)}</span><button disabled={disabled || busy} onClick={() => controller.retryTagTrends()}>{t('重试趋势查询')}</button></div>}
    {busy && <p role="status" className="trend-note">{t('正在读取趋势窗口…')}</p>}
    {!page && !busy && !view.trendError && <p className="trend-note">{t('查看 DTS 回退、重复、大间隔和结构问题，再定位到对应 Tag 与原始字节。')}</p>}
    {page && <>
      <p className="trend-coverage" role="status">{t('趋势窗口 Tag [{start}, {next}) · {length} 条 / 已索引 {total}', { start: page.bounds.start, next: page.bounds.next, length: page.points.length, total: page.bounds.total })}{sourcePartial ? t(' · 部分索引，仅覆盖已保留 Tag') : ''}</p>
      <div className="trend-controls">
        <div className="trend-metrics" role="group" aria-label={t('趋势指标')}>{Object.entries(metricNames).map(([value, label]) => <button key={value} type="button" aria-pressed={metric === value} onClick={() => controller.setTrendOptions({ trendMetric: value as TrendMetric })}>{t(label)}</button>)}</div>
        <label htmlFor="trend-type">{t('图中类型')}<select id="trend-type" value={type} onChange={event => controller.setTrendOptions({ trendType: event.target.value as TrendType })}>{Object.entries(trendTypeNames).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
        <label htmlFor="trend-point">{t('定位本窗口 Tag')}<select id="trend-point" value={points.some(point => point.tagId === view.trendSelectedId) ? view.trendSelectedId! : ''} disabled={readDisabled || busy || !points.length} onChange={event => { if (event.target.value) controller.selectTrendTag(event.target.value); }}><option value="">{t('选择一个 Tag')}</option>{points.map(point => <option key={point.tagId} value={point.tagId}>Tag {point.tagId} · {t(trendTypeNames[trendType(point)])}</option>)}</select></label>
        <form onSubmit={event => { event.preventDefault(); try { trendGap(gapDraft); controller.setTrendOptions({ trendGapThreshold: gapDraft }); setGapError(false); } catch { setGapError(true); } }}>
          <label htmlFor="trend-gap">{t('大间隔阈值 (ms)')}<input id="trend-gap" inputMode="numeric" value={gapDraft} onChange={event => setGapDraft(event.target.value)} /></label><button>{t('应用阈值')}</button>
        </form>
      </div>
      {gapError && <p className="problem" role="alert">{t('阈值请输入 1–4294967295 的十进制整数，不带前导零；仍使用 {gap} ms。', { gap })}</p>}
      <p className="trend-note">{t('横轴为文件中的 Tag ID。DTS 差按相同类型及 Stream ID 的最近前项计算，包含配置与 filtered Tag；大间隔指正向差值 > {gap} ms。时间提示不等于媒体损坏。', { gap })}</p>
      {points.length ? <TrendChart page={page} points={points} metric={metric} gap={BigInt(gap)} selectedId={view.trendSelectedId} disabled={readDisabled || busy} onSelect={id => controller.selectTrendTag(id)} /> : <p className="trend-placeholder">{page.points.length ? t('本窗口没有所选类型的 Tag。') : t('本窗口没有 Tag，已到当前索引末尾。')}</p>}
      <p className="trend-note">{t('音频 ')}<i className="trend-key audio" />{t(' 视频 ')}<i className="trend-key video" />{t(' 脚本 ')}<i className="trend-key script" />{t(' 其他 ')}<i className="trend-key other" />{t(' · 橙色外圈为观察项。')}{metric === 'size' ? t('实点与实线是实际载荷，空心点与虚线是声明大小；缺失字节不补齐。') : t('同一类型和 Stream ID 内按源顺序连线。')}{metric === 'delta' && t(' 无已知前驱的点不绘制差值。')}</p>
      <p className="trend-note">{t('前驱回查范围 [{contextStart}, {start})，检查 {contextScanned} 条。', { contextStart: page.contextStart, start: page.bounds.start, contextScanned: page.contextScanned })}{unknown ? t('本窗口当前类型有 {unknown} 个 Tag 的前驱因回查上限未知，未推断时间异常。', { unknown }) : t('索引起点之前没有前驱时，时间差显示“—”。')}{t(' 类型选择只改变本窗口显示。')}</p>
      {selected && <div className="trend-selection" aria-label={t('当前趋势 Tag')}><div><strong>Tag {selected.tagId} · {t(trendTypeNames[trendType(selected)])} · Stream ID {selected.streamId}</strong><p>{t('DTS {dts} ms · 差值 ', { dts: selected.dts })}{selected.deltaMs ?? '—'}{t(' ms · 载荷 {availableDataSize} / {dataSize} byte · offset {offset}', { availableDataSize: selected.availableDataSize, dataSize: selected.dataSize, offset: selected.offset })}{selected.filtered ? t(' · 已过滤') : ''}</p><p>{trendContext(selected)}</p></div><div className="trend-selection-actions"><button disabled={readDisabled || busy} onClick={() => controller.selectTrendTag(selected.tagId)}>{t('读取 Tag 详情')}</button><button disabled={readDisabled || busy} onClick={() => controller.showTrendHex(selected.tagId, 'tag')}>{t('查看 Tag Hex')}</button><button disabled={readDisabled || busy} onClick={() => controller.showTrendHex(selected.tagId, 'payload')}>{t('查看 Payload Hex')}</button>{view.selectedTag?.id === selected.tagId && <a href="#tag-detail">{t('前往当前详情 ↓')}</a>}</div></div>}
      <div className="trend-issues-heading"><h3>{t('本窗口异常与时间提示 ')}<span>{t('({length} 个 Tag)', { length: flagged.length })}</span></h3><span>{t('按源顺序 · 每页 {TREND_ISSUE_PAGE_SIZE} 项', { TREND_ISSUE_PAGE_SIZE })}</span></div>
      {issueRows.length ? <div className="trend-issues-scroll"><table className="trend-issues"><thead><tr><th>{t('Tag / 定位')}</th><th>{t('观察项')}</th><th>{t('DTS / 差值 (ms)')}</th><th>{t('前驱依据')}</th><th>{t('实际 / 声明载荷 (byte)')}</th><th>{t('原始字节')}</th></tr></thead><tbody>{issueRows.map(({ point, issues }) => <tr key={point.tagId} className={view.trendSelectedId === point.tagId ? 'selected-tag' : ''}><td><button className="source-link" disabled={readDisabled || busy} aria-label={t('从趋势异常定位 Tag {tagId}', { tagId: point.tagId })} onClick={() => controller.selectTrendTag(point.tagId)}>Tag {point.tagId}</button><span className="trend-row-type">{t(trendTypeNames[trendType(point)])} · Stream {point.streamId}</span></td><td>{issues.map(issue => <span className="trend-issue" key={issue}>{t(trendIssueNames[issue])}</span>)}</td><td>{point.dts} / {point.deltaMs ?? '—'}</td><td>{point.previousTagId === null ? '—' : `Tag ${point.previousTagId} · ${point.previousDts} ms`}</td><td>{point.availableDataSize} / {point.dataSize}</td><td><button className="source-link" disabled={readDisabled || busy} aria-label={t('从趋势异常查看 Tag {tagId} Hex', { tagId: point.tagId })} onClick={() => controller.showTrendHex(point.tagId, 'tag')}>Tag Hex</button><button className="source-link" disabled={readDisabled || busy} aria-label={t('从趋势异常查看 Tag {tagId} Payload Hex', { tagId: point.tagId })} onClick={() => controller.showTrendHex(point.tagId, 'payload')}>Payload Hex</button></td></tr>)}</tbody></table></div> : <p className="trend-note">{t('本窗口所显示类型没有命中这些观察项；这不代表整文件或媒体语义正常。')}</p>}
      {flagged.length > TREND_ISSUE_PAGE_SIZE && <div className="pagination"><span>{t('观察项 {value}–{value2} / {length}', { value: issueStart + 1, value2: Math.min(issueStart + TREND_ISSUE_PAGE_SIZE, flagged.length), length: flagged.length })}</span><div><button disabled={issueStart === 0} onClick={() => setIssuePage(Math.max(0, issueStart / TREND_ISSUE_PAGE_SIZE - 1))}>{t('上一观察页')}</button><button disabled={issueStart + TREND_ISSUE_PAGE_SIZE >= flagged.length} onClick={() => setIssuePage(issueStart / TREND_ISSUE_PAGE_SIZE + 1)}>{t('下一观察页')}</button></div></div>}
      <p className="trend-note">{t('图和观察项仅覆盖当前窗口，沿用原始时间戳，不展开回绕。点击 Tag 会打开其普通索引与详情并退出 Tag 筛选；趋势窗口保留。')}<a href="#tag-trends">{t('返回趋势窗口')}</a></p>
    </>}
  </section>;
}

function TrendChart({ page, points, metric, gap, selectedId, disabled, onSelect }: {
  page: TagTrendPage; points: TagTrendPoint[]; metric: TrendMetric; gap: bigint; selectedId: string | null; disabled: boolean; onSelect: (id: string) => void;
}) {
  const domain = trendDomain(points, metric);
  const hitWidth = trendHitWidth(page.bounds.start, page.bounds.next);
  const groups = new Map<string, TagTrendPoint[]>();
  for (const point of points) { const key = `${point.typeCode}:${point.streamId}`; const group = groups.get(key) ?? []; group.push(point); groups.set(key, group); }
  const x = (point: TagTrendPoint) => trendX(point.tagId, page.bounds.start, page.bounds.next);
  const path = (group: TagTrendPoint[], declared = false) => {
    let drawing = false;
    return group.map(point => {
      const value = declared ? BigInt(point.dataSize) : trendValue(point, metric);
      if (value === null) { drawing = false; return ''; }
      const part = `${drawing ? 'L' : 'M'}${x(point).toFixed(3)},${trendY(value, domain).toFixed(3)}`;
      drawing = true; return part;
    }).join(' ');
  };
  return <div className="trend-chart-scroll"><svg className="trend-chart" viewBox={`0 0 ${TREND_PLOT.width} ${TREND_PLOT.height}`} role="group" aria-label={t('{value}趋势图，点击或按回车选择 Tag', { value: t(metricNames[metric]) })}>
    <title>{t(metricNames[metric])}{t(' · 源顺序 Tag [{start}, {next})', { start: page.bounds.start, next: page.bounds.next })}</title>
    {[domain.max, (domain.max + domain.min) / 2n, domain.min].map((tick, index) => <g key={index}><line className="trend-grid" x1={TREND_PLOT.left} x2={TREND_PLOT.right} y1={trendY(tick, domain)} y2={trendY(tick, domain)} /><text x={TREND_PLOT.left - 12} y={trendY(tick, domain) + 4} textAnchor="end">{tick.toString()}</text></g>)}
    <text x={TREND_PLOT.left} y="14">{metric === 'size' ? 'byte' : 'ms'}</text><text x={TREND_PLOT.left} y="224">{page.bounds.start}</text><text x={TREND_PLOT.right} y="224" textAnchor="end">{(unsigned(page.bounds.next) - 1n).toString()}</text><text x="535" y="241" textAnchor="middle">{t('Tag ID · 文件顺序')}</text>
    {[...groups].map(([key, group]) => <g key={key} className={`trend-series ${trendType(group[0])}`}><path d={path(group)} />{metric === 'size' && <path className="declared" d={path(group, true)} />}</g>)}
    {points.map(point => {
      const value = trendValue(point, metric);
      if (value === null) return null;
      const issues = trendIssues(point, gap), chosen = selectedId === point.tagId;
      const label = t('趋势点 Tag {tagId}，{value}，{value2} {value3}，{value4}', { tagId: point.tagId, value: t(trendTypeNames[trendType(point)]), value2: t(metricNames[metric]), value3: value, value4: issues.map(issue => t(trendIssueNames[issue])).join(t('、')) || t('无观察项') });
      return <g key={point.tagId} className={`trend-dot ${trendType(point)}${issues.length ? ' has-issue' : ''}${chosen ? ' is-selected' : ''}`}>
        {metric === 'size' && <circle className="trend-declared-point" cx={x(point)} cy={trendY(BigInt(point.dataSize), domain)} r="4" aria-hidden="true" />}
        <circle cx={x(point)} cy={trendY(value, domain)} r={chosen ? 6 : 3.5} />
        <rect className="trend-hit" x={x(point) - hitWidth / 2} y={trendY(value, domain) - 9} width={hitWidth} height="18" role="button" aria-label={label} aria-pressed={chosen} aria-disabled={disabled} tabIndex={disabled ? -1 : 0} onClick={() => { if (!disabled) onSelect(point.tagId); }} onKeyDown={event => { if (!disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelect(point.tagId); } }}><title>{label} · offset {point.offset}</title></rect>
      </g>;
    })}
  </svg></div>;
}
