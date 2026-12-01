const pages = {
  balloon: ['第一章 · 气球反作用力', '让气球自己跑起来', '给气球打气再松手，看它怎样靠喷出的空气前进。', '气球跑起来了', '空气往后喷，气球就往前跑，火箭起飞的道理和它一样。'],
  cannon: ['第二章 · 高山大炮', '把炮弹打得更远', '调整初速度，让炮弹落到更远的地方。', '看懂了速度决定落点', '初速度越大，炮弹落点越远；到 7.9 km/s，它就不再落回地面。'],
  vertical: ['第二章 · 垂直发射', '升空后要不要转向', '两边都竖直起飞，比一比一直竖直飞和升空后转向，哪种能进入轨道。', '升空后转向才进轨道', '一直竖直飞会落回地面；升空后转向水平，7.9 km/s 就能绕地球飞行。'],
  thrust: ['第三章 · 推力与载荷', '让火箭飞得更高', '调推力、自重和载荷，找出让火箭离地并飞得最高的组合。', '找到能起飞的组合', '推力盖过自重与载荷，火箭才能离地；推力越大飞得越高，载荷越重飞得越低。'],
  comparison: ['第三章 · 为什么要分级', '看看为什么要分级', '单级小、单级大、三级三枚火箭同时上升，看谁最后飞得更快。', '同样的燃料跑得更远', '同样多的推进剂，三级比单级大火箭的理想速度快一截，多出来的那部分就来自丢掉的空壳。'],
  separation: ['第三章 · 分级分离', '看火箭一级一级卸下', '跟着提示完成五次操作，最后展开太阳翼，卫星就进入轨道。', '卫星进入近地轨道', '一级一级卸下，火箭越飞越轻，最后把卫星送入轨道。'],
  assembly: ['第三章 · 认识与组装火箭', '把火箭拼起来', '认识十一项部件，把它们装回一枚完整的三级火箭。', '组装完成', '十一个部件全部到位，一枚完整的三级火箭就立起来了。']
};

export function createRocketCourseDialogs({ app, navigation, advance, inspect }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'completion-dialog rocket-objective';
  dialog.setAttribute('aria-labelledby', 'rocket-objective-title');
  dialog.setAttribute('aria-describedby', 'rocket-objective-body');
  dialog.innerHTML = `<article class="completion-paper">
    <img class="completion-clip" src="../../shared/components/completion-assets/clip.png" alt="">
    <p class="completion-kicker"></p>
    <h2 class="completion-title" id="rocket-objective-title"></h2>
    <p class="completion-body" id="rocket-objective-body"></p>
    <div class="completion-actions"><button type="button" class="completion-confirm" autofocus>开始实验 →</button></div>
  </article>`;
  document.body.append(dialog);
  const confirm = dialog.querySelector('button');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let page, completion, acknowledged = false, shown = false, deferredHint, fold;

  function enter(next) {
    if (next === page) return;
    completion?.destroy();
    completion = null;
    fold?.cancel();
    if (dialog.open) dialog.close();
    page = next;
    shown = acknowledged = false;
    deferredHint = null;
    const [kicker, title, body] = pages[page];
    dialog.querySelector('.completion-kicker').textContent = kicker;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('.completion-body').textContent = body;
    confirm.disabled = false;
    app.inert = true;
    dialog.showModal();
  }

  dialog.addEventListener('cancel', event => event.preventDefault());
  confirm.onclick = async () => {
    confirm.disabled = true;
    if (!reducedMotion.matches) {
      const from = dialog.getBoundingClientRect();
      const to = navigation.getBoundingClientRect();
      const dx = (to.left + to.right - from.left - from.right) / 2;
      const dy = (to.top + to.bottom - from.top - from.bottom) / 2;
      fold = dialog.animate([
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.18)` }
      ], { duration: 450, easing: 'cubic-bezier(.45,0,.25,1)' });
      try { await fold.finished; } catch { return; }
      fold = null;
    }
    dialog.close();
    acknowledged = true;
    app.inert = false;
    navigation.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    const hint = deferredHint;
    deferredHint = null;
    hint?.();
  };

  return {
    enter,
    get objectiveOpen() { return dialog.open; },
    afterObjective(callback) {
      if (acknowledged) callback();
      else deferredHint = callback;
    },
    rearm(key) {
      if (key === page) shown = false;
    },
    complete(key) {
      if (key !== page || !acknowledged || shown) return;
      const [kicker, , , title, body] = pages[key];
      const final = key === 'assembly';
      completion ??= new window.StageCompletionDialog();
      // Final confirmation returns to the existing full-rocket inspection view.
      shown = completion.show({
        kicker: `${kicker} · 完成`, title, body,
        action: final ? '查看完整火箭' : '前往下一步 →'
      }, final ? inspect : advance);
    }
  };
}
