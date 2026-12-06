import { useEffect, useState } from 'react'
import { earthTrip, spaceTrip, type TripId } from '../state/earthTown'

/** 町の VR から出かけているあいだ：どの VR か（展示・VR コーナー）、自分の船の航海か、クリアしたか。
 *  earthTrip・spaceTrip はただの入れ物で描きかえを起こさないので、0.4 秒ごとに見る */
export type InVr = { from: TripId | null; voyage: boolean; ok: boolean }

export function useInVr(): InVr {
  const read = (): InVr => ({ from: earthTrip.from, voyage: spaceTrip.ship !== null, ok: earthTrip.ok })
  const [v, setV] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => {
      const n = read()
      setV((o) => (o.from === n.from && o.voyage === n.voyage && o.ok === n.ok ? o : n))
    }, 400)
    return () => window.clearInterval(id)
  }, [])
  return v
}
