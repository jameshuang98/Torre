import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { FLOORS, floorAt, SKILLS, type Floor, type SkillId } from '../../ascent/floors';
import { dailyQuest, QUEST_PUZZLES } from '../../ascent/quest';
import { skillLevel } from '../../ascent/skills';
import { asIfLeft, currentFloor, isLocked, runState, useAscentProgress, type AscentProgress } from '../../ascent/store';
import { useDrillDay } from '../../drills/useDrillDay';
import { useGamesProgress } from '../../games/store';
import { buildSquareStyles, MARK, noteArrows, noteMarks } from '../../chess/squareStyles';
import { Board } from '../../components/Board';
import { CheckIcon, CrownIcon, LockIcon } from '../../components/icons';
import { Meter } from '../../components/Meter';
import { nextRank, rankFor } from '../../puzzles/ranks';
import { displayRating, isProvisional, puzzlesUntilSettled } from '../../puzzles/rating';
import { usePuzzleProgress, type PuzzleProgress } from '../../puzzles/store';
import { getOpening } from '../../openings/registry';
import { RankBadge, RatingValue } from '../puzzles/PuzzleStats';
import { unlockText } from './FloorPage';
import { lessonFor, type LessonStep } from './lessons';
import { WORDS } from './words';

type FloorStatus = 'cleared' | 'open' | 'locked';

function floorStatus(progress: AscentProgress, floor: Floor): FloorStatus {
  if (floor.number <= progress.cleared.length) return 'cleared';
  return isLocked(progress, floor.number) ? 'locked' : 'open';
}

/** The tower: every floor on a strip, the chosen one on a card, and your rank, quest and skills under it. */
export default function AscentPage() {
  const saved = useAscentProgress();
  const puzzles = usePuzzleProgress();
  // This page only looks: a puzzle still open may be on the board in another tab, so it's shown as a miss, not settled.
  const progress = asIfLeft(saved);
  const [selected, setSelected] = useState<number | null>(null);
  const floor = floorAt(selected ?? currentFloor(progress))!;

  return (
    <div className="page ascent">
      <h1 className="visually-hidden">Ascent</h1>
      <Tower progress={progress} selected={floor.number} onSelect={setSelected} />
      <div className="ascent__main">
        <FloorCard floor={floor} progress={progress} left={saved.run?.open != null && saved.run.floor === floor.number} />
        <div className="ascent__stats">
          <RankCard progress={puzzles} />
          <QuestCard puzzles={puzzles} ascent={progress} />
          <SkillsCard progress={puzzles} />
        </div>
      </div>
    </div>
  );
}

const isBoss = (floor: Floor) => floor.kind === 'puzzles' && floor.skill === null;

function topic(floor: Floor): string {
  if (floor.kind === 'opening') return 'Opening';
  return floor.skill ? SKILLS[floor.skill].name : 'Boss';
}

interface TowerProps {
  progress: AscentProgress;
  selected: number;
  onSelect: (floor: number) => void;
}

function Tower({ progress, selected, onSelect }: TowerProps) {
  return (
    <ol className="tower" aria-label="Floors">
      {FLOORS.map((floor) => {
        const status = floorStatus(progress, floor);
        const boss = isBoss(floor);
        return (
          <li key={floor.number} className="tower__floor">
            <button
              type="button"
              className={`rung rung--${status}${boss ? ' rung--boss' : ''}`}
              aria-pressed={floor.number === selected}
              aria-label={`Floor ${floor.number}, ${floor.name}${boss ? ', boss' : ''}, ${status}`}
              title={floor.name}
              onClick={() => onSelect(floor.number)}
            >
              <span className="rung__number">{boss ? <CrownIcon /> : floor.number}</span>
              {status === 'cleared' ? <CheckIcon /> : status === 'locked' ? <LockIcon /> : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

interface FloorCardProps {
  floor: Floor;
  progress: AscentProgress;
  /** This floor's run was left with a puzzle or a line on the board. */
  left: boolean;
}

function FloorCard({ floor, progress, left }: FloorCardProps) {
  const { number, name, teaser, gate } = floor;
  const words = WORDS[floor.kind];
  const status = floorStatus(progress, floor);
  const run = progress.run?.floor === number ? runState(progress.run) : null;
  const running = run?.status === 'running';
  const above = floorAt(number + 1);
  const preview = floor.kind === 'opening' ? openingPreview(floor.slug) : lessonFor(number)[0];
  const lesson = `/ascent/${number}`;

  return (
    <section className="card floor-card" aria-label={`Floor ${number}`}>
      <div className="floor-card__text">
        <p className="eyebrow">
          Floor {number} of {FLOORS.length} · {topic(floor)}
        </p>
        <h2 className="floor-card__name">{name}</h2>
        <p className="muted">{teaser}</p>
        <ul className="floor-card__rules">
          <li>
            <strong>{gate.deck.length}</strong> {floor.kind === 'opening' ? 'lines to play from memory' : 'puzzles after a short lesson'}
          </li>
          <li>
            <strong>{gate.maxMisses === 0 ? 'No' : gate.maxMisses}</strong> {gate.maxMisses === 1 ? 'miss' : 'misses'} allowed
          </li>
          {above && status !== 'cleared' ? (
            <li>
              Opens <strong>floor {above.number}</strong>: {above.name}
            </li>
          ) : null}
          {status === 'cleared' ? (
            <li className="floor-card__best">
              <CheckIcon /> Cleared. {words.best(progress.cleared[number - 1]!, floor)}
            </li>
          ) : null}
        </ul>
        {status === 'locked' ? (
          <p className="floor-card__lock">
            <LockIcon /> {unlockText(floor)}
          </p>
        ) : null}
        {run && (running || left) ? (
          <p className="floor-card__run">
            {running ? `${words.soFar(run)}.` : null}{' '}
            {left ? words.left(run) : null}{' '}
            {left && run.status === 'failed' ? 'That was one too many, so this try is over.' : null}
          </p>
        ) : null}
        {status === 'locked' ? null : (
          <div className="floor-card__actions">
            {running ? (
              <>
                <Link to={`${lesson}/gate`} className="btn btn--primary">
                  Continue
                </Link>
                <Link to={lesson} className="btn">
                  {words.review}
                </Link>
              </>
            ) : (
              <>
                <Link to={lesson} className="btn btn--primary">
                  {words.read}
                </Link>
                <Link to={`${lesson}/gate`} className="btn">
                  {words.skip}
                </Link>
              </>
            )}
          </div>
        )}
      </div>
      {preview ? <Preview key={number} step={preview} /> : null}
    </section>
  );
}

/** The position that defines an opening. */
function openingPreview(slug: string): PreviewLine {
  const { side, keyPlies, lines } = getOpening(slug)!;
  const line = lines[0]!.parsed;
  return { you: side === 'white' ? 'w' : 'b', line: { ...line, moves: line.moves.slice(0, keyPlies) } };
}

type PreviewLine = Pick<LessonStep, 'you' | 'line'>;

/** Where the lesson's first step ends, or an opening begins. Only a picture: it can't be focused or played on. */
function Preview({ step }: { step: PreviewLine }) {
  const last = step.line.moves.at(-1);
  const moved = last ? [last.from, last.to].map((square) => ({ square, layer: MARK.lastMove })) : [];
  return (
    <div className="floor-card__board" inert>
      <Board
        id="preview"
        showNotation={false}
        fen={last?.fenAfter ?? step.line.startFen}
        orientation={step.you === 'w' ? 'white' : 'black'}
        arrows={last?.note ? noteArrows(last.note) : []}
        squareStyles={buildSquareStyles([...moved, ...(last?.note ? noteMarks(last.note) : [])])}
      />
    </div>
  );
}

/** Every rank is this many rating points wide. E goes on down, so its bar stays empty below 600. */
const RANK_WIDTH = 200;

function RankCard({ progress }: { progress: PuzzleProgress }) {
  const { rating } = progress;
  const rank = rankFor(rating.rating);
  const next = nextRank(rating.rating);
  const provisional = isProvisional(rating);
  const shown = displayRating(rating.rating);
  const settle = provisional ? puzzlesUntilSettled(rating) : 0;
  return (
    <section className="card stat-card" aria-label="Rank">
      <div className="stat-card__rank">
        <RankBadge rank={rank} provisional={provisional} />
        <div>
          <p className="stat-card__rating">
            <RatingValue rating={rating.rating} provisional={provisional} />
          </p>
          <p className="stat-card__note">{next ? `${next.at - shown} to rank ${next.rank}` : 'The highest rank'}</p>
        </div>
      </div>
      <Meter value={next ? 1 - (next.at - shown) / RANK_WIDTH : 1} />
      {provisional ? (
        <p className="stat-card__note">
          Provisional (?): it settles after about {settle} more {settle === 1 ? 'puzzle' : 'puzzles'} near your rating.
        </p>
      ) : null}
    </section>
  );
}

function QuestCard({ puzzles, ascent }: { puzzles: PuzzleProgress; ascent: AscentProgress }) {
  const quest = dailyQuest(puzzles, ascent, useDrillDay().day, useGamesProgress().cards);
  const { done, goal } = quest.reviews;
  return (
    <section className="card stat-card" aria-label="Daily Quest">
      <h2 className="eyebrow">Daily Quest</h2>
      <Goal name={`Try ${QUEST_PUZZLES} puzzles`} done={Math.min(quest.puzzles, QUEST_PUZZLES)} goal={QUEST_PUZZLES} />
      <Goal name="Attempt a floor" done={quest.floorTried ? 1 : 0} goal={1} />
      {goal === 0 ? (
        <Goal name="No openings due" />
      ) : (
        <Goal
          name={done < goal ? <Link to="/library/review">{reviewGoal(goal)}</Link> : reviewGoal(goal)}
          done={done}
          goal={goal}
        />
      )}
      {quest.complete ? <p className="stat-card__note">Complete. A new one starts tomorrow.</p> : null}
    </section>
  );
}

const reviewGoal = (goal: number) => `Review ${goal} opening ${goal === 1 ? 'move' : 'moves'}`;

/** One part of the quest. Without numbers there's nothing to do for it today, so it's done. */
function Goal({ name, done, goal }: { name: ReactNode; done?: number; goal?: number }) {
  const counted = done !== undefined && goal !== undefined;
  return (
    <StatRow name={name} value={counted ? done / goal : 1}>
      {!counted || done >= goal ? <CheckIcon /> : null} {counted ? `${done} / ${goal}` : 'Done'}
    </StatRow>
  );
}

function SkillsCard({ progress }: { progress: PuzzleProgress }) {
  return (
    <section className="card stat-card" aria-label="Skills">
      <h2 className="eyebrow">Skills</h2>
      {(Object.keys(SKILLS) as SkillId[]).map((id) => {
        const { level, solved, needed } = skillLevel(progress, id);
        return (
          <StatRow key={id} name={SKILLS[id].name} value={solved / needed}>
            <span className="stat-row__count">
              {solved} / {needed}
            </span>{' '}
            Lv {level}
          </StatRow>
        );
      })}
    </section>
  );
}

function StatRow({ name, value, children }: { name: ReactNode; value: number; children: ReactNode }) {
  return (
    <div className="stat-row">
      <span>{name}</span>
      <span className="stat-row__value">{children}</span>
      <Meter value={value} />
    </div>
  );
}
