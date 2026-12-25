'use client';

// ההחלקה בין המסכים: מודיע ל-lib/slide.js שהמסך החדש מוכן, ומחזיק את האנימציה.
// הסרגל התחתון (thv-tabbar) נשאר במקום, ורק התוכן מחליק.
import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { slideReady } from '../lib/slide';

const css = `
html { background: #FBF8F3; }
::view-transition-old(root), ::view-transition-new(root) { animation-duration: .34s; animation-timing-function: cubic-bezier(.3,.7,.2,1); animation-fill-mode: both; mix-blend-mode: normal; }
::view-transition-old(root) { animation-name: thvOutRight; }
::view-transition-new(root) { animation-name: thvInLeft; }
html[data-slide="back"]::view-transition-old(root) { animation-name: thvOutLeft; }
html[data-slide="back"]::view-transition-new(root) { animation-name: thvInRight; }
::view-transition { background: #FBF8F3; }
::view-transition-group(thv-tabbar) { animation-duration: 0s; }
::view-transition-old(thv-tabbar), ::view-transition-new(thv-tabbar) { animation: none; mix-blend-mode: normal; }
::view-transition-old(thv-tabbar):only-child { animation: thvBarOut .2s ease both; }
::view-transition-new(thv-tabbar):only-child { animation: thvBarIn .3s ease both; }
@keyframes thvOutRight { to { transform: translateX(calc(100% - var(--slide-x, 0px))); } }
@keyframes thvInLeft { from { transform: translateX(calc(-100% + var(--slide-x, 0px))); } }
@keyframes thvOutLeft { to { transform: translateX(calc(-100% - var(--slide-x, 0px))); } }
@keyframes thvInRight { from { transform: translateX(calc(100% + var(--slide-x, 0px))); } }
@keyframes thvBarOut { to { opacity: 0; } }
@keyframes thvBarIn { from { opacity: 0; } }
`;

export default function SlideStage() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    slideReady();
  }, [pathname]);
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
