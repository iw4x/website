// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// A dropdown drawn by the page rather than by the system, in place of a
// <select>.
//
// The select stays where it is, hidden, and remains the one place the
// value lives: picking an option sets the select's value and fires the
// same input and change events that the select itself would, so whatever
// listens to the select (the form, say) can't tell the difference. And
// without the script, the select is simply what the reader gets.
//
// It is the select-only combobox of the WAI-ARIA Authoring Practices: a
// button (role combobox) that keeps the focus, and a listbox that opens
// under it, whose current option the button points to with
// aria-activedescendant. The keys are those of the pattern:
//
//   closed  Down, Up, Enter, Space, Alt+Down open; Home and End open at
//           the first and last option; a letter opens at the next option
//           that starts with it
//   open    Down, Up, Home, End, PageDown, PageUp move; Enter, Space, and
//           Tab pick; Escape and Alt+Up close without picking; a letter
//           moves to the next option that starts with it
//
// Note that the options are read from the select each time it opens, and
// again whenever its options change, so code that changes the select
// directly (new options, a reset) only needs to call sync() for the label
// to follow.
//

import {gsap, moving, add, text} from './motion';

let count = 0;

export class dropdown
{
  #select;
  #button;
  #label;
  #list;
  #options = [];           // The option elements of the list.
  #active = -1;            // The index of the current option, if open.
  #open = false;
  #tween = null;
  #typed = '';
  #typed_time = 0;

  // Replace the select with a dropdown. The listeners go with the signal,
  // which ajaxify aborts when the page goes.
  //
  constructor (select, signal)
  {
    const id = `dropdown-${++count}`;
    const label = document.querySelector (`label[for="${select.id}"]`);

    this.#select = select;

    this.#button = document.createElement ('button');
    this.#button.type = 'button';
    this.#button.id = id;
    this.#button.className = 'dropdown-button';
    this.#button.setAttribute ('role', 'combobox');
    this.#button.setAttribute ('aria-haspopup', 'listbox');
    this.#button.setAttribute ('aria-expanded', 'false');
    this.#button.setAttribute ('aria-controls', id + '-list');

    this.#label = document.createElement ('span');
    this.#label.className = 'dropdown-label';

    const chevron = document.createElementNS ('http://www.w3.org/2000/svg',
                                              'svg');
    chevron.setAttribute ('viewBox', '0 0 16 16');
    chevron.setAttribute ('width', '16');
    chevron.setAttribute ('height', '16');
    chevron.setAttribute ('aria-hidden', 'true');
    chevron.innerHTML = '<path d="m4 6 4 4 4-4" fill="none" ' +
                        'stroke="currentColor" stroke-width="1.5" ' +
                        'stroke-linecap="round" stroke-linejoin="round"/>';

    this.#button.append (this.#label, chevron);

    this.#list = document.createElement ('ul');
    this.#list.id = id + '-list';
    this.#list.className = 'dropdown-list';
    this.#list.setAttribute ('role', 'listbox');
    this.#list.tabIndex = -1;

    // The label now names the button, which is also what a click on it
    // focuses. Both the button and the list take their name from it.
    //
    if (label !== null)
    {
      label.id ||= id + '-label';
      label.htmlFor = id;
      this.#button.setAttribute ('aria-labelledby', `${label.id} ${id}`);
      this.#list.setAttribute ('aria-labelledby', label.id);
    }

    const wrapper = document.createElement ('div');
    wrapper.className = 'dropdown';
    wrapper.append (this.#button, this.#list);

    select.hidden = true;
    select.after (wrapper);

    this.#build ();
    this.sync ();
    this.#listen (signal);

    new MutationObserver (() =>
    {
      this.#build ();
      this.sync ();
    }).observe (select, {childList: true, subtree: true});

    signal.addEventListener ('abort', () => this.#tween?.kill ());
  }

  // Make the label show the select's current option.
  //
  sync ()
  {
    const o = this.#select.selectedOptions[0];

    this.#label.textContent = o?.textContent ?? '';
    this.#label.translate = o?.translate ?? true;

    const k = this.#select.selectedIndex;

    this.#options.forEach ((e, i) =>
      e.setAttribute ('aria-selected', String (i === k)));
  }

  // Build the list from the select's options.
  //
  #build ()
  {
    const f = document.createDocumentFragment ();

    this.#options = [...this.#select.options].map ((o, i) =>
    {
      const e = document.createElement ('li');

      e.id = `${this.#list.id}-${i}`;
      e.className = 'dropdown-option';
      e.setAttribute ('role', 'option');
      e.textContent = o.textContent;
      e.translate = o.translate;

      f.append (e);
      return e;
    });

    this.#list.replaceChildren (f);

    if (this.#open)
      this.#move (Math.min (this.#active, this.#options.length - 1));
  }

  #listen (signal)
  {
    const o = {signal};

    this.#button.addEventListener ('click', () =>
    {
      if (this.#open)
        this.#close ();
      else
        this.#show (this.#select.selectedIndex);
    }, o);

    this.#button.addEventListener ('keydown', (e) => this.#key (e), o);

    // Pick with the pointer. Note that we prevent the pointerdown's default
    // so that the button keeps the focus, which is what the pattern wants
    // and what keeps the list from closing on blur.
    //
    this.#list.addEventListener ('pointerdown', (e) => e.preventDefault (), o);

    this.#list.addEventListener ('click', (e) =>
    {
      const i = this.#options.indexOf (e.target.closest ('.dropdown-option'));

      if (i !== -1)
      {
        this.#pick (i);
        this.#close ();
      }
    }, o);

    this.#list.addEventListener ('pointermove', (e) =>
    {
      const i = this.#options.indexOf (e.target.closest ('.dropdown-option'));

      if (i !== -1 && i !== this.#active)
        this.#move (i, false);
    }, {passive: true, ...o});

    // Close when the focus or a press goes anywhere else.
    //
    this.#button.addEventListener ('blur', () => this.#close (), o);

    document.addEventListener ('pointerdown', (e) =>
    {
      if (this.#open &&
          !this.#button.contains (e.target) &&
          !this.#list.contains (e.target))
        this.#close ();
    }, o);
  }

  #key (e)
  {
    const n = this.#options.length;
    const last = n - 1;
    const page = 10;

    if (!this.#open)
    {
      switch (e.key)
      {
        case 'ArrowDown':
        case 'ArrowUp':
        case 'Enter':
        case ' ':
        {
          e.preventDefault ();
          this.#show (this.#select.selectedIndex);
          return;
        }
        case 'Home':
        {
          e.preventDefault ();
          this.#show (0);
          return;
        }
        case 'End':
        {
          e.preventDefault ();
          this.#show (last);
          return;
        }
      }

      if (this.#typeahead (e))
        this.#show (this.#active);

      return;
    }

    switch (e.key)
    {
      case 'ArrowDown':
      {
        e.preventDefault ();

        if (e.altKey)
          break;

        this.#move (Math.min (this.#active + 1, last));
        return;
      }
      case 'ArrowUp':
      {
        e.preventDefault ();

        if (e.altKey)
        {
          this.#close ();
          return;
        }

        this.#move (Math.max (this.#active - 1, 0));
        return;
      }
      case 'Home':      e.preventDefault (); this.#move (0); return;
      case 'End':       e.preventDefault (); this.#move (last); return;
      case 'PageDown':
      {
        e.preventDefault ();
        this.#move (Math.min (this.#active + page, last));
        return;
      }
      case 'PageUp':
      {
        e.preventDefault ();
        this.#move (Math.max (this.#active - page, 0));
        return;
      }
      case 'Enter':
      case ' ':
      {
        e.preventDefault ();
        this.#pick (this.#active);
        this.#close ();
        return;
      }
      case 'Tab':
      {
        // Fall through to the browser after picking, so that the focus
        // moves on as usual.
        //
        this.#pick (this.#active);
        this.#close ();
        return;
      }
      case 'Escape':
      {
        e.preventDefault ();
        this.#close ();
        return;
      }
    }

    this.#typeahead (e);
  }

  // Move to the next option that starts with what the reader has typed in
  // the last half second, if the key is a letter. Return true if it was.
  //
  #typeahead (e)
  {
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey)
      return false;

    e.preventDefault ();

    const now = performance.now ();

    this.#typed = now - this.#typed_time < 500 ? this.#typed + e.key : e.key;
    this.#typed_time = now;

    const s = this.#typed.toLocaleLowerCase ();
    const n = this.#options.length;

    // Start after the current option when repeating a single letter, so
    // that pressing it again cycles through the options with it.
    //
    const from = this.#typed.length === 1
      ? Math.max (this.#active, this.#select.selectedIndex) + 1
      : Math.max (this.#active, 0);

    for (let k = 0; k !== n; k++)
    {
      const i = (from + k) % n;

      if (this.#options[i].textContent.toLocaleLowerCase ().startsWith (s))
      {
        if (this.#open)
          this.#move (i);
        else
          this.#active = i;

        return true;
      }
    }

    return true;
  }

  // Make the option at i the current one and, if scroll, bring it into
  // view.
  //
  #move (i, scroll = true)
  {
    this.#options[this.#active]?.classList.remove ('active');
    this.#active = i;

    const e = this.#options[i];

    if (e === undefined)
    {
      this.#button.removeAttribute ('aria-activedescendant');
      return;
    }

    e.classList.add ('active');
    this.#button.setAttribute ('aria-activedescendant', e.id);

    if (scroll)
      e.scrollIntoView ({block: 'nearest'});
  }

  // Set the select to the option at i, firing the select's events if that
  // changes it.
  //
  #pick (i)
  {
    if (i < 0 || i === this.#select.selectedIndex)
      return;

    this.#select.selectedIndex = i;
    this.sync ();

    this.#select.dispatchEvent (new Event ('input', {bubbles: true}));
    this.#select.dispatchEvent (new Event ('change', {bubbles: true}));
  }

  // Open the list at the option at i.
  //
  // The animation is created once and then played forward to open and
  // backward to close, which also does the right thing when the reader
  // changes their mind halfway. It belongs to the page, so that it goes
  // with it, unless there is no page (the dropdown outlived it), in which
  // case it belongs to nobody, the same as the dropdown.
  //
  #show (i)
  {
    if (this.#open)
      return;

    this.#open = true;
    this.#button.setAttribute ('aria-expanded', 'true');

    const make = () => gsap.fromTo (this.#list,
                                    {autoAlpha: 0, y: -4},
                                    {...text,
                                     autoAlpha: 1,
                                     y: 0,
                                     ease: 'power2.out',
                                     paused: true});

    this.#tween ??= add (make) ?? make ();
    this.#tween.duration (moving () ? 0.14 : 0).timeScale (1).play ();

    this.sync ();
    this.#move (Math.max (i, 0));
  }

  #close ()
  {
    if (!this.#open)
      return;

    this.#open = false;
    this.#button.setAttribute ('aria-expanded', 'false');
    this.#button.removeAttribute ('aria-activedescendant');
    this.#options[this.#active]?.classList.remove ('active');
    this.#active = -1;

    this.#tween?.timeScale (1.5).reverse ();
  }
}
