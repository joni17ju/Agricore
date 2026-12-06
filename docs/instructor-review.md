# Instructor review: Module 3 Pest Identification

**Status: needs instructor confirmation.**

The clues, answers and explanations in the Module 3 game
(`backend/content/pest-id/module-3.json`) are written from the Module 3
lessons. A few clues needed simple facts that are standard biology but are
**not stated in the lesson text**: what a millipede's antennae look like,
where a wolf spider hunts, and similar. They are listed below so an
instructor can confirm or correct them. Nothing else in the game goes beyond
the lessons.

To change a fact, edit `backend/content/pest-id/build-module-3.cjs`, run it
(`node backend/content/pest-id/build-module-3.cjs`) and run the install
script again (see `docs/pest-identification.md`). Instructors can also edit
a level's JSON from the mission settings screen.

## Identification key questions and their sources

The Bug Lab keys (updated 2026-12-05) start with the core Module 3 idea:
**arthropod pest or vertebrate pest**. Every question, and where it comes
from:

- **Lesson** means the Module 3 lesson text states it; the passage is quoted.
- **Standard fact** means the lesson does not state it; an instructor should
  confirm it (tick the box).

| Level | Question (feature it needs) | Answers | Source |
|---|---|---|---|
| 1, 6 | Does it have fur or feathers, or a hard outer shell with jointed legs? (body covering) | Fur or feathers: it has a backbone · A hard outer shell and jointed legs | Arthropod side: **Lesson 1**, "All arthropods share a segmented body, paired jointed appendages and a hard exoskeleton". Vertebrate side (fur or feathers, a backbone): **standard fact** [ ] |
| 1, 6 | Does it have gnawing teeth and fur, or a beak and feathers? (mouth, beak or teeth) | Gnawing front teeth and fur → rodent · A beak and feathers → bird | Gnawing: **Lesson 5**, "Rodents gnaw on storage buildings, sacks, wires…". Fur on rodents, beak and feathers on birds: **standard fact** [ ] |
| 1, 6 | How many legs does it have? (legs) | 6 legs · 8 legs · Many legs | **Lesson 1**, "Count the legs: six means insect; eight means mite or spider", and the arthropod table: millipedes "2 pairs of legs per body segment", centipedes "1 pair of legs per segment" |
| 2–4 | How many pairs of wings does it have? (wings) | One pair of clear wings · Two pairs | **Lesson 3**, "Diptera: Only one pair of wings; hind pair reduced to halteres" |
| 2–4, 6 | What are the front wings like? (wings) | Hard covers · Tiny scales · Leathery or half hard · Narrow and fringed (level 4) · Thin, clear and net-veined (level 6) | **Lesson 3**: Coleoptera "Hard front wings (elytra) meeting in a straight line"; Lepidoptera "Four wings covered with tiny scales"; Orthoptera "Leathery narrow front wings"; Hemiptera "half-hard front wings; others: uniform wings held roof-like"; Thysanoptera "Narrow wings with fringe of hairs"; Neuroptera (lacewings) is listed. Net-veined wings of dragonflies (Odonata): **standard fact** [ ] |
| 2–4 | What are its mouthparts like? (mouth) | A long beak for piercing and sucking · Strong jaws for chewing | **Lesson 3**: Hemiptera "Piercing-sucking beak"; Orthoptera "Chewing" |
| 3–4 | Does it have wings? (wings) | Yes: an adult with wings · No wings: a larva | **Lesson 2**, complete metamorphosis: "the larva looks very different from the adult"; "usually only the larvae of moths and beetles damage the crop" |
| 3–4 | What legs does the larva have? (legs) | True legs and fleshy false legs (caterpillar) · Only true legs, C-shaped body (grub) | **Standard fact** [ ] (the lesson names caterpillars and grubs but not their legs) |
| 5 | What covers its body? (body covering) | Fur · Feathers · Dry scales | **Standard fact** [ ] (Lesson 5 names rats and birds as vertebrate pests but does not describe fur or feathers) |
| 5 | What are its front teeth like? (beak or teeth) | Long gnawing front teeth → rodent · Many small pointed teeth → shrew | Gnawing: **Lesson 5** (rodents gnaw). Shrew teeth: **standard fact** [ ] |
| 5 | What is its beak like? (beak or teeth) | Short, thick, cone-shaped → seed-eating bird · Hooked → bird of prey | **Lesson 5** names the rice-eating maya (sparrows, munias). Beak shapes: **standard fact** [ ] |
| 6 | How does it hold its wings, and what is its body like? (body) | Held out flat, long thin abdomen → dragonfly · Folded like a roof → lacewing | **Standard fact** [ ] |

Notes for the review:

- [ ] **The first question has 14 words.** It was given word for word. Every
      other sentence in the keys has at most 14 words; the checker
      (`npm run check:pest-lab`) enforces this.
- [ ] **Each level now has 3 specimens (lab 4), and the hints are gone.**
      Level 1: rice-field rat, grasshopper, wolf spider. Level 2: rice bug,
      oriental fruit fly, rice weevil. Level 3: brown planthopper, yellow stem
      borer, fall armyworm larva. Level 4: rhinoceros beetle grub, fall
      armyworm moth, thrips. Level 5: rice-field rat, house mouse, tree
      sparrow. Level 6: lady beetle, green lacewing, lynx spider. Every key
      question is still reached. The millipede, centipede, diamondback moth,
      munia and dragonfly are no longer played; their notes below stay for
      students who already earned those Pest Dex cards. Please confirm the
      choice.
- [ ] **Level 1 now mixes vertebrates and arthropods.** The specimens were the
      rice-field rat and Eurasian tree sparrow (the same photos as level 5),
      the grasshopper, the wolf spider, the millipede and the centipede.
      Millipede and centipede end at one result, "Arthropod: millipede or
      centipede". The "Why?" text still tells them apart.
- [ ] **The new "Hard outer shell" features** on the level 1 and level 6
      arthropods are written from Lesson 1 (exoskeleton, jointed
      appendages).

## The clock and the speed bonus

Each level has a clock of 90 seconds a specimen (4:30 for 3 specimens). The
student presses Start after the tutorial; the server keeps the time.

- The score and the pass mark (70) use **accuracy only**. A slow student can
  still pass with full marks.
- XP for a passed run is the accuracy XP times (0.8 + 0.2 x speed factor).
  The speed factor is 1 when the level is finished within 40% of the time,
  falls to 0 at the limit, and stays 0 after it. So a perfect slow run earns
  80% of the level's XP and a perfect fast run 100%.
- When the time runs out the student can keep playing; only the bonus is
  gone.
- Replays earn only the part of the total that beats the best earlier run.

- [ ] **Time limit:** confirm 90 seconds a specimen is fair for your
      students (it is `timeLimitSeconds` in each level and can be changed
      in the content file).

## Teaching choices to confirm

- [ ] **Level 6, barn owl:** included as a *vertebrate predator* of rats and
      mice, alongside the insect, spider and fungus natural enemies.
- [ ] **Level 6, lynx spider:** answer "Brown planthopper eggs and nymphs".
      Lynx spiders are general predators; "planthoppers and leafhoppers"
      may be the better wording.
- [ ] **Level 6, lady beetle and green lacewing:** both answer "Aphids and
      other small, soft insects".
- [ ] **Level 5, house mouse:** answer "Keep harvested grain in rodent-proof
      storage" (the lesson's storage advice applied to the mouse).
- [ ] **Level 5, Asian house rat and Polynesian rat:** both answer "Manage
      the stubble after harvest and act as a community".
- [ ] **Level 5, scaly-breasted munia:** answer "Plant and harvest within
      about two weeks of neighbouring farms" (synchronous planting).

## Clue facts not in the lesson text

### Level 1: Arthropod or Vertebrate?

**Wolf spider** (l1-wolf-spider)
- [ ] Fangs that bite and hold its prey.
- [ ] Hunts on the ground and at the base of rice plants.

**Millipede** (l1-millipede)
- [ ] One pair of short antennae.
- [ ] Damp soil and leaf litter.

**Giant centipede** (l1-centipede)
- [ ] One pair of long antennae.
- [ ] Hides under stones, logs and leaf litter.

**Pill bug (woodlouse)** (l1-pill-bug)
- [ ] Chewing: it feeds mostly on decaying plant matter.
- [ ] Many legs (seven pairs); it can roll into a ball.
- [ ] Damp places under pots, stones and mulch.

### Level 2: Name That Order

**Rice weevil** (l2-weevil)
- [ ] Chewing mouthparts at the tip of a long snout.
- [ ] Elbowed antennae on the snout.

**Diamondback moth** (l2-diamondback)
- [ ] Long, thin antennae.
- [ ] Its caterpillars chew holes in cabbage and other crucifer leaves.

**Western flower thrips** (l2-thrips)
- [ ] An extremely small insect, smaller than a grain of rice.

**Subterranean termite** (l2-termite)
- [ ] Short, bead-like antennae.

**Earwig** (l2-earwig)
- [ ] Hides in soil, leaf litter and in the whorls of corn plants.

**Rice bug** (l2-rice-bug)
- [ ] Long antennae.
- [ ] Sucks the milky sap of developing rice grains, leaving empty or spotted grains.

### Level 3: Pests in the Field

**Brown planthopper** (l3-bph)
- [ ] Very short antennae.

**Fall armyworm** (l3-faw)
- [ ] Three pairs of true legs, plus fleshy prolegs on the abdomen.

**Coconut rhinoceros beetle** (l3-crb)
- [ ] Short, clubbed antennae.
- [ ] Strong, spiny legs and a horn on the head.

**Brown planthopper** (l3-bph)
- [ ] Very short antennae.

**Green leafhopper** (l3-glh)
- [ ] On rice leaves.

**Banana aphid** (l3-aphid)
- [ ] Most are wingless; winged forms appear as the colony grows.
- [ ] Leaf bases and the stem of banana plants.

### Level 4: Pick the Tactic

**Coconut rhinoceros beetle** (l4-crb-grub)
- [ ] Three pairs of short legs near the head.

### Level 2: Name That Order

**Western flower thrips** (l2-thrips)
- [ ] An extremely small insect, smaller than a grain of rice.

### Level 4: Pick the Tactic

**Western flower thrips** (l4-thrips)
- [ ] Hides inside flowers and young leaves.

### Level 5: Rats and Rice Birds

**Asian house rat** (l5-house-rat)
- [ ] Gnawing front teeth (incisors) that keep growing.
- [ ] Four legs, fur and a long, scaly tail.
- [ ] Gnawing front teeth (incisors) that keep growing.
- [ ] Four legs, fur and a long, scaly tail.

**Polynesian rat** (l5-polynesian-rat)
- [ ] A small rat of fields and villages.

**Asian house rat** (l5-house-rat)
- [ ] Gnawing front teeth (incisors) that keep growing.
- [ ] Four legs, fur and a long, scaly tail.

**House mouse** (l5-mouse)
- [ ] Four legs, fur and a long tail; much smaller than a rat.

**Asian house rat** (l5-house-rat)
- [ ] Gnawing front teeth (incisors) that keep growing.
- [ ] Four legs, fur and a long, scaly tail.

**House mouse** (l5-mouse)
- [ ] The house mouse damages stored grain: keeping harvested grain in rodent-proof storage protects it.

**Eurasian tree sparrow** (l5-tree-sparrow)
- [ ] Two legs; feathered body; a dark spot on each cheek.
- [ ] A short, thick, cone-shaped beak for cracking seeds.

**Scaly-breasted munia** (l5-munia)
- [ ] Two legs; feathers with a scaly pattern on the breast.

**Eurasian tree sparrow** (l5-tree-sparrow)
- [ ] A short, thick, cone-shaped beak for cracking seeds.

**Java sparrow** (l5-java-sparrow)
- [ ] Two legs; a large, thick beak and a large cheek patch.

**Eurasian tree sparrow** (l5-tree-sparrow)
- [ ] A short, thick, cone-shaped beak for cracking seeds.

### Level 6: Friends of the Farmer

**Six-spotted lady beetle** (l6-lady-beetle)
- [ ] Six short legs under a rounded, dome-shaped body.
- [ ] None to crops: adults and larvae eat aphids and other small insects.

### Level 2: Name That Order

**Diamondback moth** (l2-diamondback)
- [ ] Long, thin antennae.

**Rice bug** (l2-rice-bug)
- [ ] Long antennae.

### Level 1: Arthropod or Vertebrate?

**Wolf spider** (l1-wolf-spider)
- [ ] Fangs that bite and hold its prey.

### Level 6: Friends of the Farmer

**Lynx spider** (l6-lynx-spider)
- [ ] Hunts on rice and other crop leaves.

**Trichogramma wasp** (l6-trichogramma)
- [ ] Short, elbowed antennae.
- [ ] Its young develop inside the egg of another insect.

**Green muscardine fungus** (l6-metarhizium)
- [ ] No mouthparts: the fungus grows through the body of the insect.
- [ ] Powdery spores cover the dead insect (green muscardine).
- [ ] Spreads by spores to new hosts.

**Globe skimmer dragonfly** (l6-dragonfly)
- [ ] Flies over rice paddies and ponds.

**Barn owl** (l6-barn-owl)
- [ ] A hooked beak for tearing prey.
- [ ] Two legs with sharp talons.
- [ ] None to crops: it hunts rats and mice at night.
- [ ] Roosts in barns, trees and buildings near fields.
- [ ] A bird of prey with talons that hunts at night: the barn owl, a natural enemy of rats (a vertebrate predator).
