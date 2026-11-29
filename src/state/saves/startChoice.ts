import { registerSave } from '../save'
import { ui } from '../../i18n'

// 起動したときの「自由探検・キャンペーン」の選択（ui/StartChoice.tsx）：最後に選んだほう
registerSave({ name: 'start-mode', label: () => ui().saveData.entries.startMode })
