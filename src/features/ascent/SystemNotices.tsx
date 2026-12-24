import { useId } from 'react';
import { pendingNotices, type Notice } from '../../ascent/notices';
import { QUEST_PUZZLES } from '../../ascent/quest';
import { dismissNotice, useAscentProgress } from '../../ascent/store';
import { usePuzzleProgress } from '../../puzzles/store';
import { RankBadge } from '../puzzles/PuzzleStats';

/** The System's pop-ups. Each stays until you dismiss it, and never takes focus or covers the board. */
export function SystemNotices() {
  const notices = pendingNotices(usePuzzleProgress(), useAscentProgress());
  return (
    // Always there, so screen readers announce what appears in it.
    <div className="system" role="status" aria-label="System">
      {notices.map((notice) => (
        <SystemWindow key={notice.kind} notice={notice} />
      ))}
    </div>
  );
}

function SystemWindow({ notice }: { notice: Notice }) {
  const titleId = useId();
  return (
    <div className="system__window">
      {notice.kind === 'rank' ? <RankBadge rank={notice.rank} /> : null}
      <div className="system__text">
        <p className="system__label">System</p>
        <p className="system__title" id={titleId}>
          {notice.kind === 'rank' ? `You are now rank ${notice.rank}` : 'Daily Quest complete'}
        </p>
        <p className="system__detail">
          {notice.kind === 'rank' ? 'Your puzzle rating sets it.' : `${QUEST_PUZZLES} puzzles and a floor attempt, done today.`}
        </p>
      </div>
      <button type="button" className="btn btn--small" aria-describedby={titleId} onClick={() => dismissNotice(notice)}>
        Dismiss
      </button>
    </div>
  );
}
