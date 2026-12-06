// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The homepage's module (see ajaxify.js for when it runs).
//
// What comes in as the page scrolls is the same on every page (see
// modules/motion.js), so all that is left here is the answers, which open
// and close with an animation.
//

import {gsap, moving, add, refresh} from '../modules/motion';

// Animate the answer of the details element open or closed.
//
// The element opens and closes the usual way, so that find in page (which
// opens it by itself) and a reader without motion get what they would
// without the script. We only take over the click on the summary to
// animate the height of the answer: to open, we open the element first and
// animate from nothing to the answer's height, and to close, we animate to
// nothing first and close the element once we get there.
//
function toggle (details)
{
  const answer = details.querySelector ('.faq-answer');

  // An answer that is closing is still open, and a click on it then means
  // the reader changed their mind, so it opens again from where it is.
  //
  // Either way, everything under the answer moves once the height settles,
  // and with it where the scroll triggers there have to fire.
  //
  add (() =>
  {
    if (!details.open || details.classList.contains ('closing'))
    {
      const from = details.open ? answer.offsetHeight : 0;

      details.open = true;
      details.classList.remove ('closing');
      gsap.fromTo (answer,
                   {height: from},
                   {height: 'auto',
                    duration: 0.35,
                    ease: 'power2.out',
                    overwrite: true,
                    clearProps: 'height',
                    onComplete: refresh});
    }
    else
    {
      details.classList.add ('closing');
      gsap.to (answer, {
        height: 0,
        duration: 0.25,
        ease: 'power2.in',
        overwrite: true,
        onComplete: () =>
        {
          details.open = false;
          details.classList.remove ('closing');
          gsap.set (answer, {clearProps: 'height'});
          refresh ();
        }});
    }
  });
}

export function init ({root})
{
  root.querySelector ('.faq')?.addEventListener ('click', (e) =>
  {
    const s = e.target.closest ('summary');

    if (s === null || !moving ())
      return;

    e.preventDefault ();
    toggle (s.parentElement);
  });
}
