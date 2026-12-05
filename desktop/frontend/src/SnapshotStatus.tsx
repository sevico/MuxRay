import type { Controller, ViewState } from './controller';
import { t } from './locale.ts';

export function SnapshotStatus({ view, controller, message }: { view: ViewState; controller: Controller; message: (code: string) => string }) {
  if (!view.saveState) return null;
  const failed = view.saveError !== null;
  return <section className={`snapshot-status${failed ? ' has-error' : ''}`} aria-label={t('诊断快照保存状态')} role={failed ? 'alert' : 'status'}>
    <div><strong>{t('诊断快照 · ')}{view.saveSourceName || t('当前文件')}</strong>
      {view.savePending ? <p>{view.saveState === 'recovering' ? t('正在确认原保存请求的结果。') : t('正在等待保存完成。')}{t(' 浏览变化不会更新这份快照；关闭文件不会撤销已开始的保存。')}</p> :
        view.saveState === 'saved' ? <p>{t('已保存 {saveFileName} · {saveBytesWritten} byte', { saveFileName: view.saveFileName, saveBytesWritten: view.saveBytesWritten })}</p> :
        view.saveState === 'canceled' ? <p>{t('已取消保存。')}</p> : <p>{t('保存失败。')}</p>}
      {view.saveError && <p>{message(view.saveError)}{view.savePending && t(' 保存状态尚未确定，请确认原请求；不会重复弹出保存窗口。')}</p>}
    </div>
    {view.saveRetry && <button onClick={() => controller.retrySave()}>{t('确认保存结果')}</button>}
  </section>;
}
