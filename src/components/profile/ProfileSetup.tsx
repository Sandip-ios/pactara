import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { profileSetup } from '@/lib/profile-view';

export function ProfileSetup({ crewName, joined, photo, goal, checkIns, isPublic = false, onPhoto, onGoal, onCheckIn, onJoin }: { crewName: string; joined: boolean; photo: boolean; goal: boolean; checkIns: number; isPublic?: boolean; onPhoto: () => void; onGoal: () => void; onCheckIn: () => void; onJoin: () => void }) {
  const setup = profileSetup({ joined, photo, goal, checkIns, isPublic });
  if (!setup.visible) return null;
  const items = [
    { key: 'join', title: 'Join a crew', subtitle: joined ? `You're in ${crewName}` : '', action: onJoin },
    { key: 'photo', title: 'Add a photo', subtitle: "So your crew knows it's you", action: onPhoto },
    ...(isPublic ? [] : [{ key: 'goal', title: 'Set your goal', subtitle: 'One line your crew sees on your profile', action: onGoal }]),
    { key: 'check-in', title: 'Do your first check-in', subtitle: '5 seconds of proof starts your streak', action: onCheckIn },
  ];
  return <section aria-label="Finish setting up" className="profile-card profile-setup">
    <div className="flex items-baseline justify-between"><div className="profile-setup-title">Finish setting up</div><div className="profile-setup-count">{setup.done} of {items.length}</div></div>
    <progress className="profile-progress" aria-label="Setup progress" max={items.length} value={setup.done} />
    {items.map((item, i) => {
      const done = setup.rows[i];
      const content = <><span className={`profile-setup-check ${done ? 'done' : ''}`}>{done && <Check size={15} />}</span><span className={`profile-setup-copy ${done ? 'done' : ''}`}><strong>{item.title}</strong><small>{item.subtitle}</small></span></>;
      return done ? <div key={item.key} className="profile-setup-row">{content}</div> : item.key === 'check-in' ? <div key={item.key} className="profile-setup-row">{content}<Button variant="ghost" className="profile-control profile-primary profile-setup-start" onClick={onCheckIn}>Check in</Button></div> : <Button key={item.key} variant="ghost" className="profile-control profile-setup-row" onClick={item.action}>{content}</Button>;
    })}
  </section>;
}
