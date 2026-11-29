import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { allSetHeadingSize } from '@/lib/all-set-heading';
import { allSetIsPrivate } from '@/lib/first-open';
import { NewProfileAvatar } from './NewOwnProfile';
import { ownNewProfileOptions } from './profile-query';
import './first-open.css';

export function AllSetScreen({ username, birthday, isPrivate, onHome }: { username: string | null; birthday: string | null; isPrivate: boolean; onHome: () => void }) {
  const { data: profile } = useQuery(ownNewProfileOptions);
  const firstName = profile?.name.trim().split(/\s+/)[0] || '';
  const title = `You're all set${firstName ? `, ${firstName}` : ''}`;
  const heading = useRef<HTMLHeadingElement>(null);
  const [headingSize, setHeadingSize] = useState<32 | 28 | 24>(32);
  useEffect(() => {
    const element = heading.current;
    const context = document.createElement('canvas').getContext('2d');
    if (!element || !context) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const style = getComputedStyle(element);
      setHeadingSize(allSetHeadingSize(element.clientWidth, size => {
        context.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
        return Math.max(...title.split(/\s+/).map(word => context.measureText(word).width));
      }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    void document.fonts.ready.then(measure);
    return () => { disposed = true; observer.disconnect(); };
  }, [title]);
  return <div className="redesign-step3 new-all-set">
    <div className="new-all-set-content" data-scroll-root>
      <div className="new-all-set-avatar"><NewProfileAvatar url={profile?.avatarUrl ?? null} size={96} /></div>
      <h1 ref={heading} data-size={headingSize}>{title}</h1>
      <p>@{username} · {allSetIsPrivate(isPrivate, birthday) ? 'Private' : 'Public'} profile<br />Your crews, streaks and check-ins came with you.</p>
    </div>
    <div className="new-username-footer new-all-set-footer"><Button className="new-username-continue" onClick={onHome}>Go to Home</Button></div>
  </div>;
}