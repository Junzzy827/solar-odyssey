import { useEffect, useState } from 'react'
import { ui } from '../../i18n'
import { isTouchDevice } from '../../state/input'
import { DUSK_FADE, SKY_IDS, closeScope, earthNow, goToSky, releaseSky, skyCount, useEarthTown, type SkyId } from '../../state/earthTown'
import { AIM_HOLD, SCOPE_FOV, SKY, earthScope, skyAngle, skyArrow } from './earthSky'

// 天文台の望遠鏡の画面：丸い視野、まん中の輪、さがす天体の一覧、ヒントの矢印、見つけたときのカード。
// 空そのものは 3D の場面（EarthObservatory の NightSky）を、せまい画角のカメラで見ている。

const ICON: Record<SkyId, string> = { moon: '🌙', jupiter: '🟠', saturn: '🪐' }
/** ヒントの矢印を出すまでの秒数（見つけられないまま、これだけたったら） */
const ARROW_AFTER = 7

/** 望遠鏡をのぞいているあいだの画面 */
export function ScopePanel() {
  const found = useEarthTown((s) => s.found)
  const foundNew = useEarthTown((s) => s.foundNew)
  const sky = useEarthTown((s) => s.sky)
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const t = ui().earthTown
  const next = SKY_IDS.find((id) => !sky[id]) ?? null
  // ヒントの矢印：次にさがす天体のほうを指す（視野の外にあって、しばらく見つけられないとき）
  let arrow: number | null = null
  if (!found && next && earthScope.idle > ARROW_AFTER) {
    const far = skyAngle(earthScope.az, earthScope.alt, SKY[next].az, SKY[next].alt) > SCOPE_FOV * 0.4 * (Math.PI / 180)
    if (far) arrow = skyArrow(earthScope.az, earthScope.alt, next)
  }
  const held = found ? 1 : Math.min(1, earthScope.held / AIM_HOLD)
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div className="earth-scope">
      <div className="earth-scope-mask" />
      <div className={`earth-scope-ring${earthScope.aim ? ' aim' : ''}${found ? ' lock' : ''}`} style={{ ['--p' as string]: `${held * 360}deg` }} />
      {arrow !== null && (
        <div className="earth-scope-arrow" style={{ transform: `rotate(${-arrow}deg)` }}>
          <i>➤</i>
        </div>
      )}
      <div className="earth-scope-top">
        <b>🔭 {t.scope.title}</b>
        {SKY_IDS.map((id) => (
          <span key={id} className={sky[id] ? 'on' : id === next ? 'next' : ''}>
            {sky[id] ? '✓' : ICON[id]} {t.scope.body[id].name}
          </span>
        ))}
      </div>
      {!found && (
        <div className="earth-scope-hint">
          <p>{next ? t.astro.hint[next] : t.scope.allFound}</p>
          <small>{isTouchDevice() ? t.scope.hintTouch : t.scope.hintPc}</small>
          <button onPointerDown={stop} onClick={closeScope}>
            {t.scope.leave}
            <kbd>E</kbd>
          </button>
        </div>
      )}
      {found && (
        <div className="earth-scope-card" onPointerDown={stop}>
          <b>
            {foundNew && <em>{t.scope.found}</em>}
            {ICON[found]} {t.scope.body[found].name}
          </b>
          {t.scope.body[found].facts.map((f, i) => (
            <p key={i}>{f}</p>
          ))}
          <div className="earth-card-buttons">
            <button className="go" title={t.scope.goNote.replace('{name}', t.scope.body[found].name)} onClick={() => goToSky(found)}>
              {t.scope.go}
            </button>
            <button onClick={releaseSky}>
              {t.scope.more}
              <kbd>E</kbd>
            </button>
          </div>
          <small>{t.scope.goNote.replace('{name}', t.scope.body[found].name)}</small>
        </div>
      )}
    </div>
  )
}

/** 昼と夜を切りかえる暗転（まん中で切りかわる） */
export function Dusk() {
  const dusk = useEarthTown((s) => s.dusk)
  const night = useEarthTown((s) => s.night)
  // 暗転を始めたときの向き（夜へ・朝へ）を、終わるまで持っておく
  const [toNight, setToNight] = useState(true)
  useEffect(() => {
    if (dusk) setToNight(!useEarthTown.getState().night)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dusk])
  if (!dusk) return null
  void night
  return (
    <div className="earth-dusk" style={{ animationDuration: `${DUSK_FADE}s`, animationDelay: `${-(earthNow() - dusk).toFixed(3)}s` }} onPointerDown={(e) => e.stopPropagation()}>
      {toNight ? ui().earthTown.scope.toNight : ui().earthTown.scope.toDay}
    </div>
  )
}

/** 手帳の「星さがし」：見つけた天体をおすと、宇宙船でそこへ出発する */
export function SkySearch() {
  const sky = useEarthTown((s) => s.sky)
  const t = ui().earthTown.scope
  const n = skyCount(sky)
  return (
    <div className="earth-sky">
      <b>🔭 {t.count.replace('{n}', String(n))}</b>
      <div>
        {SKY_IDS.map((id) => (
          <button key={id} className={sky[id] ? 'on' : ''} disabled={!sky[id]} onClick={() => goToSky(id)}>
            {ICON[id]} {t.body[id].name}
            {sky[id] && <i>🚀</i>}
          </button>
        ))}
      </div>
      <small>{n ? t.passportGo : t.passportHint}</small>
    </div>
  )
}
