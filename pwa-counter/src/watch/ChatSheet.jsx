import { censorName } from '../censor.js';
import Sheet from '../components/Sheet.jsx';
import { ChatForm, ChatList } from './Chat.jsx';
import { taunts } from './commentary.js';

/** Côté spectateur : des vannes prêtes selon ce qui vient de se passer. */
export default function ChatSheet({ chat, fans, players, me, about, onSend, onClose }) {
  return (
    <Sheet title="Lance une vanne" onClose={onClose}>
      {chat.length > 0 && <ChatList chat={chat} fans={fans} players={players} isMine={m => !m.from_player && m.sender_id === me} />}
      <ChatForm lines={n => taunts(censorName(about.player), about.level, n)} placeholder="Ou la tienne" onSend={onSend} />
    </Sheet>
  );
}
