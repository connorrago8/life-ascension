import { type Person, type RoomStats } from '../../lib/chores/board';
import { RoomArt, roomKey } from './RoomArt';

/** The apartment as a floor plan of room tiles. A tile glows once every chore in it is done. */
export function RoomMap({ rooms, selected, onSelect }: { rooms: RoomStats[]; selected: string | null; onSelect: (area: string) => void }) {
  return (
    <nav className="room-map" aria-label="Rooms">
      {rooms.map((room) => (
        <button
          key={room.area} type="button" onClick={() => onSelect(room.area)}
          className={`room-tile room-${roomKey(room.area)}${room.cleared ? ' is-cleared' : ''}${selected === room.area ? ' is-selected' : ''}`}
          aria-pressed={selected === room.area} data-testid={`room-${roomKey(room.area)}`} data-cleared={room.cleared}
        >
          <RoomArt area={room.area} />
          <span className="room-name">{room.area}</span>
          <span className="room-pips" aria-hidden="true">
            {room.pips.map((who: Person | null, index) => (
              <i key={index} className={who ? `pip pip-${who}` : 'pip'} />
            ))}
          </span>
          <span className="room-count">{room.cleared ? '✦ Cleared' : `${room.done}/${room.total}`}</span>
        </button>
      ))}
    </nav>
  );
}
