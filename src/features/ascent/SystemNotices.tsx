import { useEffect, useId } from 'react';
import type { Notice } from '../../ascent/notices';
import { QUEST_PUZZLES } from '../../ascent/quest';
import { collectNotices, dismissNotice, useAscentProgress } from '../../ascent/store';
import { useDrillDay } from '../../drills/useDrillDay';
import { useGamesProgress } from '../../games/store';
import { usePuzzleProgress } from '../../puzzles/store';
import { RankBadge } from '../puzzles/PuzzleStats';

/** The System's pop-ups. Each stays until you dismiss it, and never takes focus or covers a board you're playing on. */
export default function SystemNotices() {
  const puzzles = usePuzzleProgress();
  const ascent = useAscentProgress();
  const { day } = useDrillDay();
  const { cards } = useGamesProgress();
  useEffect(() => collectNotices(day), [puzzles, ascent, day, cards]);
  return (
    // Always there, so screen readers announce what appears in it.
    <div className="system" role="status" aria-label="System">
      {ascent.notices.map((notice) => (
        <SystemWindow key={notice.kind} notice={notice} />
      ))}
    </div>
  );
}

function title(notice: Notice): string {
  if (notice.kind === 'quest') return 'Daily Quest complete';
  return notice.from === null ? `You start at rank\u00a0${notice.rank}` : `Rank up: ${notice.from} to ${notice.rank}`;
}

function detail(notice: Notice): string {
  if (notice.kind === 'quest') return `${QUEST_PUZZLES} puzzles, a floor attempt and any opening reviews that were due.`;
  return notice.from === null ? 'Your puzzle rating has settled, and it sets your rank.' : 'Your puzzle rating took you there.';
}

function SystemWindow({ notice }: { notice: Notice }) {
  const titleId = useId();
  return (
    <div className="system__window">
      {notice.kind === 'rank' ? <RankBadge rank={notice.rank} /> : null}
      <div className="system__text">
        <p className="system__label">System</p>
        <p className="system__title" id={titleId}>
          {title(notice)}
        </p>
        <p className="system__detail">
          {detail(notice)}
        </p>
      </div>
      <button type="button" className="btn btn--small" aria-describedby={titleId} onClick={() => dismissNotice(notice.kind)}>
        Dismiss
      </button>
    </div>
  );
}
