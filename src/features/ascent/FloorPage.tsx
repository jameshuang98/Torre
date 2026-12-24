import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { FLOORS, floorAt, type Floor } from '../../ascent/floors';
import { asIfLeft, currentFloor, isLocked, useAscentProgress } from '../../ascent/store';

/** Finds the floor named in the URL and shows it, unless it's locked or there's no such floor. */
export function FloorPage({ children }: { children: (floor: Floor) => ReactNode }) {
  const { floor: param = '' } = useParams();
  // As if any open puzzle was left: the gate is about to settle it, and that can open this floor.
  const progress = asIfLeft(useAscentProgress());
  const floor = /^\d+$/.test(param) ? floorAt(Number(param)) : undefined;

  if (!floor) {
    return (
      <div className="page page--narrow">
        <h1>No such floor</h1>
        <p className="muted">The tower has {FLOORS.length} floors.</p>
        <Link to="/ascent" className="btn">
          Back to the tower
        </Link>
      </div>
    );
  }
  if (isLocked(progress, floor.number)) {
    const current = currentFloor(progress);
    return (
      <div className="page page--narrow">
        <p className="eyebrow">Floor {floor.number}</p>
        <h1>{floor.name} is locked</h1>
        <p className="muted">
          {unlockText(floor)} You’re on floor {current}.
        </p>
        <Link to="/ascent" className="btn btn--primary">
          Back to the tower
        </Link>
      </div>
    );
  }
  return children(floor);
}

/** "Clear floor 2, Count the defenders, to open it." */
export function unlockText(floor: Floor): string {
  const below = floorAt(floor.number - 1)!;
  return `Clear floor ${below.number}, ${below.name}, to open it.`;
}

/** The top of a lesson or a gate. */
export function FloorHeader({ floor, children }: { floor: Floor; children?: ReactNode }) {
  return (
    <header className="floor-header">
      <Link to="/ascent" className="backlink">
        ← The tower
      </Link>
      <h1 className="floor-header__title">
        <span className="floor-header__number">Floor {floor.number}</span> {floor.name}
      </h1>
      {children}
    </header>
  );
}
