import type { Detail } from './protocol';
import type { HexSelection } from './hex';
import { selectionFromSpan } from './hex';
import { adjacentMP3Frame, keyframeEvidence, keyframeRelations, mp3FramePage, mp3FrameSelection, mp3Dependency } from './codec-details';
import type { MP3DependencySource } from './codec-details';
import { t } from './locale.ts';

const dependencyReasons: Record<string, string> = {
  no_backward_reference: '不依赖前序槽位', within_tag: '来源均在当前 Tag 内', across_tags: '已定位跨 Tag 来源', start_of_file: '已到文件起点，历史不足',
  parameters_changed: 'MPEG 版本、采样率或声道配置改变', stream_changed: 'FLV 音频流标识改变', audio_codec_changed: '音频编码改变',
  invalid_frame: '帧头或边界不可确认', crc_invalid: 'CRC 未通过', invalid_side_info: 'side-info 无效或不完整', invalid_main_data_length: '主数据声明位数超出窗口',
  unparsed_audio_suffix: '前序音频 Tag 尾部未解析', unsupported_tag: '遇到无法分类的 Tag', filtered_audio: '音频载荷经过过滤', truncated_audio: '音频载荷截断',
  audio_header_missing: '缺少音频头', target_unavailable: '目标帧不可用', tag_budget: '前序 Tag 数达到上限', audio_tag_budget: '前序音频 Tag 数达到上限',
  frame_budget: '帧检查数量达到上限', coverage_budget: '源范围检查预算耗尽', read_budget: '读取字节预算耗尽', source_limit: '来源条目数达到上限',
};

export function MP3FramePanel({ detail, disabled, jumpError, onSelect, onPage, onJump, onStep }: { detail: Detail; disabled: boolean; jumpError: string | null; onSelect: (index: number | null) => void; onPage: (direction: -1 | 1 | 'continue') => void; onJump: (text: string) => void; onStep: (direction: -1 | 1) => void }) {
  const frames = mp3FrameSelection(detail), page = mp3FramePage(detail);
  if (!frames && !page) return null;
  const target = page?.selected === null ? t('MP3 帧页 {requested}', { requested: page.requested }) : t('MP3 帧 {selected}', { selected: page?.selected });
  const beyondEnd = page?.stopReason === 'end' && (page.selected ?? page.requested) >= page.progress;
  return <section className="codec-evidence" aria-label={t('MP3 逐帧详情')}>
    <h3>{t('MP3 逐帧详情')}</h3>
    {page && <>
      <form className="codec-frame-controls" onSubmit={event => { event.preventDefault(); onJump((event.currentTarget.elements.namedItem('mp3-frame-index') as HTMLInputElement).value); }}>
        <label>{t('Tag 内帧号 ')}<input name="mp3-frame-index" aria-label={t('MP3 帧号')} aria-describedby="mp3-frame-jump-note" aria-invalid={jumpError ? true : undefined} type="text" inputMode="numeric" autoComplete="off" placeholder={t('从 0 开始')} disabled={disabled} /></label>
        <button type="submit" disabled={disabled}>{t('跳转 MP3 帧')}</button>
      </form>
      {jumpError && <p className="detail-note problem" role="alert">{jumpError}</p>}
      <div className="codec-frame-controls">
        <button disabled={disabled || page.state === 'preparing' || page.start === 0} onClick={() => onPage(-1)}>{t('上一 MP3 帧页')}</button>
        <button disabled={disabled || page.state !== 'ready' || page.next === null} onClick={() => onPage(1)}>{t('下一 MP3 帧页')}</button>
        {page.canContinue && <button disabled={disabled} onClick={() => onPage('continue')}>{t('继续定位 MP3 帧页')}</button>}
      </div>
      <p className="detail-note" role="status">{page.state === 'preparing' ? t('正在定位 {target}，已检查到帧 {progress} 之前。请继续定位，或输入其他帧号。', { target, progress: page.progress }) : page.state === 'stopped' ? (beyondEnd ? t('{target} 超出当前 Tag 已确认帧范围，已检查到帧 {progress} 之前。可输入较小帧号重新定位。', { target, progress: page.progress }) : t('{target} 定位停止，已检查到帧 {progress} 之前，目标帧或后续边界无法确认。可输入较小帧号重新定位；请查看详情诊断。', { target, progress: page.progress })) : t('MP3 帧页 {start} · 本页 {frames} 个帧头 · 覆盖 {bytesCovered} byte。', { start: page.start, frames: page.frames, bytesCovered: page.bytesCovered })}</p>
    </>}
    {frames && <>
    <div className="codec-frame-controls">
      <label>{t('选择帧 ')}<select key={page?.start ?? 0} aria-label={t('MP3 帧选择')} disabled={disabled} value={frames.selected ?? ''} onChange={event => onSelect(event.target.value === '' ? null : Number(event.target.value))}>
        <option value="">{page && page.start > 0 ? t('本页前两帧预览') : t('前两帧预览')}</option>
        {frames.selectable.map(index => <option key={index} value={index}>{t('帧 {index}', { index })}</option>)}
      </select></label>
      <button disabled={disabled || adjacentMP3Frame(detail, -1) === null} onClick={() => onStep(-1)}>{t('上一 MP3 帧')}</button>
      <button disabled={disabled || adjacentMP3Frame(detail, 1) === null} onClick={() => onStep(1)}>{t('下一 MP3 帧')}</button>
      <button disabled={disabled || !frames.selectable.length || frames.selected === frames.selectable.at(-1)} onClick={() => onSelect(frames.selectable.at(-1)!)}>{t('末个可选 MP3 帧')}</button>
    </div>
    <p className="detail-note" role="status">{frames.selected === null ? (page && page.start > 0 ? t('当前显示本页前两帧预览') : t('当前显示前两帧预览')) : t('当前展开 MP3 帧 {selected}', { selected: frames.selected })}{t(' · 已检查 {checked} 个帧头，{length} 帧可选（索引从 0 开始）。', { checked: frames.checked, length: frames.selectable.length })}</p>
    </>}
    <p id="mp3-frame-jump-note" className="detail-note">{t('帧号保持 Tag 内原始序号（从 0 开始）；上一帧、下一帧可跨页。每页检查最多 64 帧，预览只展开前两帧。远帧可能需要手动继续定位；依赖分析保留跨页历史。截断、未知帧长和预算停止处不会猜测后续边界。')}</p>
  </section>;
}

export function MP3DependencyPanel({ detail, disabled, onInspect, onLocate }: { detail: Detail; disabled: boolean; onInspect: () => void; onLocate: (source: MP3DependencySource, destination: 'tag' | 'hex') => void }) {
  const frames = mp3FrameSelection(detail), dependency = mp3Dependency(detail), page = mp3FramePage(detail);
  if (!frames && !dependency) return null;
  return <section className="codec-evidence" aria-label={t('MP3 跨 Tag 依赖来源')}>
    <div className="detail-heading"><h3>{t('MP3 跨 Tag 依赖来源')}</h3><button disabled={disabled || !frames?.selectable.includes(frames.selected ?? page?.start ?? 0)} onClick={onInspect}>{t('定位 MP3 依赖来源')}</button></div>
    <p className="detail-note">{t('按当前帧的 main_data_begin 查找前序 MP3 主数据槽；预览状态使用本页首帧。只说明物理范围覆盖，不判断剩余 reservoir 容量或音频能否解码。')}</p>
    {dependency && <>
      <p role="status">{t('MP3 依赖定位完成：{state} · Tag {tagId} 帧 {frameIndex} · 回指 {requested} byte，已定位 {resolved} byte，未知 {missing} byte。', { state: dependency.state, tagId: dependency.tagId, frameIndex: dependency.frameIndex, requested: dependency.requested, resolved: dependency.resolved, missing: dependency.missing })}</p>
      <p className="detail-note">{t(dependencyReasons[dependency.reason] ?? dependency.reason)}{t(' · 检查前序 Tag {scannedTags} 条，读取 {bytesRead} byte。视频交错不视为音频中断；损坏、配置切换和预算限制保留未知。', { scannedTags: dependency.scannedTags, bytesRead: dependency.bytesRead })}</p>
      <div className="detail-table-area"><table><thead><tr><th>{t('来源 Tag / 帧')}</th><th>{t('范围类型')}</th><th>{t('起点 byte')}</th><th>{t('字节数')}</th></tr></thead><tbody>{dependency.sources.map(source => <tr key={`${source.tagId}-${source.frameIndex}`}>
        <td><button className="source-link" disabled={disabled} aria-label={t('跳转 MP3 来源 Tag {tagId} 帧 {frameIndex}', { tagId: source.tagId, frameIndex: source.frameIndex })} onClick={() => onLocate(source, 'tag')}>{t('Tag {tagId} / 帧 {frameIndex}', { tagId: source.tagId, frameIndex: source.frameIndex })}</button></td>
        <td>{source.current ? t('当前帧主数据槽') : t('声明回溯窗口')}</td><td><button className="source-link" disabled={disabled} aria-label={t('定位 MP3 来源 Tag {tagId} 帧 {frameIndex}', { tagId: source.tagId, frameIndex: source.frameIndex })} onClick={() => onLocate(source, 'hex')}>{source.span.byteOffset}</button></td><td>{source.span.bitLength / 8}</td>
      </tr>)}</tbody></table>{!dependency.sources.length && <p className="detail-note">{t('没有可确认的来源范围。')}</p>}</div>
    </>}
  </section>;
}

export function KeyframeEvidencePanel({ detail, disabled, onLocate }: { detail: Detail; disabled: boolean; onLocate: (selection: HexSelection) => void }) {
  const evidence = keyframeEvidence(detail);
  if (!evidence) return null;
  const declaration = evidence.declared.value === '1' ? t('关键帧') : evidence.declared.value === '2' ? t('非关键帧') : t('类型 {value}', { value: evidence.declared.value });
  return <section className="codec-evidence" aria-label={t('H.264 关键帧声明与 NAL 证据')}>
    <h3>{t('H.264 关键帧声明与 NAL 证据')}</h3>
    <div className="codec-facts"><span>{t('FLV 声明：')}<strong>{declaration}</strong></span><span>IDR NAL：<strong>{evidence.idr === 'yes' ? t('已观察到') : evidence.idr === 'no' ? t('未观察到') : t('未知')}</strong></span><span>{t('slice 类型集合：')}<strong>{evidence.sliceTypes.join(' / ') || (evidence.sliceComplete ? t('无已观察 slice') : t('未知'))}</strong></span></div>
    <p role="status">{t(keyframeRelations[evidence.relation])}</p>
    <p className="detail-note">{t('已检查 NAL 头 {inspectedHeaders} / {retainedNALs}（保留项）；NAL 头覆盖', { inspectedHeaders: evidence.inspectedHeaders, retainedNALs: evidence.retainedNALs })}{evidence.nalComplete ? t('完整') : t('不完整')}{t('，slice 类型覆盖')}{evidence.sliceComplete ? t('完整') : t('不完整')}{t('。这是所选 Tag 的观察；I slice 不等于 IDR，多 slice 也不代表多个完整帧。')}</p>
    <div className="codec-frame-controls">
      {evidence.declared.span && <button disabled={disabled} onClick={() => onLocate(selectionFromSpan(evidence.declared.span!, 'FLV frameType'))}>{t('定位 FLV 帧类型')}</button>}
      {evidence.sources.map(field => <button key={field.id} disabled={disabled} onClick={() => onLocate(selectionFromSpan(field.span!, field.name))}>{field.name === 'evidenceNALType' ? t('定位 NAL 头证据') : field.name === 'evidenceIDRNALType' ? t('定位 IDR NAL') : t('定位 {value} slice', { value: field.name.slice('evidenceSliceType'.length) })}</button>)}
    </div>
    <p className="detail-note">{t('声明与观察的差异不直接判为损坏；这些证据不保证可独立解码，媒体概览的 GOP 仍按 FLV 声明统计。')}</p>
  </section>;
}
