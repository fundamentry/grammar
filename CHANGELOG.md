## 14.6.1

### 🩹 Fixes

- let edit switch the form of a place under keeping as set does ([2689773](https://github.com/fundamentry/grammar/commit/2689773))

## 14.6.0

### 🚀 Features

- let set switch the form of a place that cannot take the text ([7011489](https://github.com/fundamentry/grammar/commit/7011489))

### 🩹 Fixes

- refuse a removal that leaves a kept part unread ([29daf95](https://github.com/fundamentry/grammar/commit/29daf95))

## 14.5.5

### 🩹 Fixes

- keep a list's empty items when pruning reads the list again ([240a46a](https://github.com/fundamentry/grammar/commit/240a46a))

## 14.5.4

### 🩹 Fixes

- refuse an insert that switches to an alternative that adds or drops text ([6a18228](https://github.com/fundamentry/grammar/commit/6a18228))

## 14.5.3

### 🩹 Fixes

- create the member a union lacks to insert into its list ([40e23df](https://github.com/fundamentry/grammar/commit/40e23df))
- refuse an insert that finds no list to insert into ([ded949c](https://github.com/fundamentry/grammar/commit/ded949c))
- set the last item of a list where it is the head, by the grammar of the head ([871e769](https://github.com/fundamentry/grammar/commit/871e769))
- create the next item of a list to set it ([942f5c2](https://github.com/fundamentry/grammar/commit/942f5c2))
- refuse to set a part of a place that cannot be placed ([701310d](https://github.com/fundamentry/grammar/commit/701310d))
- refuse to edit a part of a place that cannot be placed ([01ca9fb](https://github.com/fundamentry/grammar/commit/01ca9fb))
- let a kept part that removal empties leave its place empty ([38034d8](https://github.com/fundamentry/grammar/commit/38034d8))
- switch to the alternative that adds the least text ([07c9030](https://github.com/fundamentry/grammar/commit/07c9030))
- insert into a missing list by switching to an alternative it keeps ([8b2a275](https://github.com/fundamentry/grammar/commit/8b2a275))

## 14.5.2

### 🩹 Fixes

- refuse to insert into what is not a list ([ac8dd3a](https://github.com/fundamentry/grammar/commit/ac8dd3a))
- make an option absent when removing empties a part it cannot re-read ([54e8ef1](https://github.com/fundamentry/grammar/commit/54e8ef1))
- create a missing list that cannot be empty with the item inserted into it ([7f1ddf5](https://github.com/fundamentry/grammar/commit/7f1ddf5))
- keep a selection's characters within the characters of the one it came from ([cd1758b](https://github.com/fundamentry/grammar/commit/cd1758b))

## 14.5.1

### 🩹 Fixes

- upgrade '@fundamentry/category' to 1.2.0 and '@fundamentry/coproduct' to 1.5.0 ([1042a19](https://github.com/fundamentry/grammar/commit/1042a19))
- place the text being written once when creating a missing place ([31dfdf1](https://github.com/fundamentry/grammar/commit/31dfdf1))
- create a missing list with one item to set its last ([b238a21](https://github.com/fundamentry/grammar/commit/b238a21))
- create a missing list with only the item inserted into it ([6aa22f2](https://github.com/fundamentry/grammar/commit/6aa22f2))

## 14.5.0

### 🚀 Features

- tell the name of the rule a selection is at ([a94f99c](https://github.com/fundamentry/grammar/commit/a94f99c))

## 14.4.0

### 🚀 Features

- tell the characters of a path's place before it is in a tree ([d28a1ab](https://github.com/fundamentry/grammar/commit/d28a1ab))

## 14.3.0

### 🚀 Features

- start a path from any rule ([4e3120f](https://github.com/fundamentry/grammar/commit/4e3120f))

## 14.2.1

### 🩹 Fixes

- refuse writes through missing places, and change nothing where no value passes ([adbba49](https://github.com/fundamentry/grammar/commit/adbba49))

## 14.2.0

### 🚀 Features

- pass where the index and values of each value ([ad26621](https://github.com/fundamentry/grammar/commit/ad26621))
- rebind a selection to another tree ([ca57e88](https://github.com/fundamentry/grammar/commit/ca57e88))
- select by paths that are in no tree yet ([20bb026](https://github.com/fundamentry/grammar/commit/20bb026))

## 14.1.1

### 🩹 Fixes

- write nothing through steps from no selected nodes ([5ccdef8](https://github.com/fundamentry/grammar/commit/5ccdef8))

## 14.1.0

### 🚀 Features

- narrow a union to its members' parts ([b8f9c5a](https://github.com/fundamentry/grammar/commit/b8f9c5a))
- step into the parts of several rules ([fcb1aef](https://github.com/fundamentry/grammar/commit/fcb1aef))
- select list elements of several rules ([2c5cd52](https://github.com/fundamentry/grammar/commit/2c5cd52))
- insert into the lists of several rules ([c7521f4](https://github.com/fundamentry/grammar/commit/c7521f4))

### 🩹 Fixes

- stop pruning at a list's least item ([dfaf7af](https://github.com/fundamentry/grammar/commit/dfaf7af))

# 14.0.0

### 🚀 Features

- export the Production type ([ad839d9](https://github.com/fundamentry/grammar/commit/ad839d9))
- prune list items a removal empties ([e296b09](https://github.com/fundamentry/grammar/commit/e296b09))
- prune list items a selection's removal empties ([0b52e31](https://github.com/fundamentry/grammar/commit/0b52e31))

### 🩹 Fixes

- create a missing place through the alternative its build takes ([92815b4](https://github.com/fundamentry/grammar/commit/92815b4))
- keep untouched nodes when removing ([00fb8ec](https://github.com/fundamentry/grammar/commit/00fb8ec))
- ⚠️  rename a rule as a production that keeps its grammar ([c3f9115](https://github.com/fundamentry/grammar/commit/c3f9115))
- ⚠️  keep the grammar of a selection that keeps parts ([3e6dad1](https://github.com/fundamentry/grammar/commit/3e6dad1))
- keep kept parts through where ([7c2d612](https://github.com/fundamentry/grammar/commit/7c2d612))

### ⚠️  Breaking Changes

- keep the grammar of a selection that keeps parts  ([3e6dad1](https://github.com/fundamentry/grammar/commit/3e6dad1))
- rename a rule as a production that keeps its grammar  ([c3f9115](https://github.com/fundamentry/grammar/commit/c3f9115))

# 13.0.0

### 🚀 Features

- ⚠️  adopt @fundamentry/scalar 5 ([2274c19](https://github.com/fundamentry/grammar/commit/2274c19))

### ⚠️  Breaking Changes

- adopt @fundamentry/scalar 5  ([2274c19](https://github.com/fundamentry/grammar/commit/2274c19))

## 12.2.1

### 🩹 Fixes

- keep parts when removing a place would also remove them ([f991379](https://github.com/fundamentry/grammar/commit/f991379))
- keep parts when removing a place would also remove them ([c64262f](https://github.com/fundamentry/grammar/commit/c64262f))

## 12.2.0

### 🚀 Features

- point to within when a rule is found only where repeated ([29c51d9](https://github.com/fundamentry/grammar/commit/29c51d9))

## 12.1.1

### 🩹 Fixes

- parse lists in linear time ([5afb6b6](https://github.com/fundamentry/grammar/commit/5afb6b6))

## 12.1.0

### 🚀 Features

- expose the characters a rule or selection can contain ([ab98994](https://github.com/fundamentry/grammar/commit/ab98994))
- offer every selection operation from any rule ([702c7b5](https://github.com/fundamentry/grammar/commit/702c7b5))

## 12.0.1

### 🩹 Fixes

- report refused text over an alternative that cannot be built ([d4653f2](https://github.com/fundamentry/grammar/commit/d4653f2))
- refuse to set a place that stays missing ([ffb15b4](https://github.com/fundamentry/grammar/commit/ffb15b4))
- report refused text over a kept part it displaces ([751e041](https://github.com/fundamentry/grammar/commit/751e041))
- refuse to put a node in a place that stays missing ([c1aba0c](https://github.com/fundamentry/grammar/commit/c1aba0c))

# 12.0.0

### 🚀 Features

- ⚠️  refuse text that does not fit its place as a misfit ([f0e1b16](https://github.com/fundamentry/grammar/commit/f0e1b16))

### ⚠️  Breaking Changes

- refuse text that does not fit its place as a misfit  ([f0e1b16](https://github.com/fundamentry/grammar/commit/f0e1b16))

# 11.0.0

### 🚀 Features

- restrict to the characters of a one-character rule ([44af8fc](https://github.com/fundamentry/grammar/commit/44af8fc))

### 🩹 Fixes

- keep parts of a restricted grammar when switching alternatives ([ad38487](https://github.com/fundamentry/grammar/commit/ad38487))

## 10.3.0

### 🚀 Features

- restrict a codec to a set of characters ([57d0219](https://github.com/fundamentry/grammar/commit/57d0219))
- keep selections of a restricted rule within its characters ([341a661](https://github.com/fundamentry/grammar/commit/341a661))

### 🩹 Fixes

- treat a set of no characters as matching nothing ([e41254e](https://github.com/fundamentry/grammar/commit/e41254e))
- expect only rules and labels that can match ([ffa91c1](https://github.com/fundamentry/grammar/commit/ffa91c1))
- reach a restricted rule set ([3d5f2a3](https://github.com/fundamentry/grammar/commit/3d5f2a3))
- keep within restricted to the characters of its grammar ([e83e7a8](https://github.com/fundamentry/grammar/commit/e83e7a8))
- say a mismatch expects nothing when nothing can match ([435688b](https://github.com/fundamentry/grammar/commit/435688b))

## 10.2.0

### 🚀 Features

- tell what a mismatch found ([eafdf73](https://github.com/fundamentry/grammar/commit/eafdf73))

## 10.1.0

### 🚀 Features

- combine mismatches into the one that reached furthest ([eb82847](https://github.com/fundamentry/grammar/commit/eb82847))
- parse text with any of a set of rules ([ee742bf](https://github.com/fundamentry/grammar/commit/ee742bf))

# 10.0.0

### 🚀 Features

- let a separated list start with a head of its own ([5d38777](https://github.com/fundamentry/grammar/commit/5d38777))
- insert a head at the start of a list and demote the former one ([e9407c1](https://github.com/fundamentry/grammar/commit/e9407c1))
- select the items of a list and promote the next item to head ([24f81bf](https://github.com/fundamentry/grammar/commit/24f81bf))
- let a list lead each element with its separator ([5543182](https://github.com/fundamentry/grammar/commit/5543182))
- switch a removal to the kept part that reads what it leaves ([d92cb73](https://github.com/fundamentry/grammar/commit/d92cb73))
- write a list in the order of its text ([b43755d](https://github.com/fundamentry/grammar/commit/b43755d))
- ⚠️  write every separated list with codec.list ([180dd1d](https://github.com/fundamentry/grammar/commit/180dd1d))
- select an optional list as a list that may be empty ([d0406f2](https://github.com/fundamentry/grammar/commit/d0406f2))

### 🩹 Fixes

- refuse to insert into a missing place that cannot be built ([949ddfa](https://github.com/fundamentry/grammar/commit/949ddfa))
- ⚠️  refuse to choose between the shortest defaults of an alternation ([6d1c4c0](https://github.com/fundamentry/grammar/commit/6d1c4c0))
- settle every rule a removal changes, or refuse it ([f2dee6f](https://github.com/fundamentry/grammar/commit/f2dee6f))

### ⚠️  Breaking Changes

- write every separated list with codec.list  ([180dd1d](https://github.com/fundamentry/grammar/commit/180dd1d))
- refuse to choose between the shortest defaults of an alternation  ([6d1c4c0](https://github.com/fundamentry/grammar/commit/6d1c4c0))

## 9.0.1

### 🩹 Fixes

- blame a lost kept part over a route that cannot be built ([5cefb01](https://github.com/fundamentry/grammar/commit/5cefb01))

# 9.0.0

### 🚀 Features

- ⚠️  find values as options ([d4021c9](https://github.com/fundamentry/grammar/commit/d4021c9))
- ⚠️  migrate to '@fundamentry/range' 3.3.0 ([c41bb5c](https://github.com/fundamentry/grammar/commit/c41bb5c))
- keep the text of a document beside its latest reading ([be3a2ac](https://github.com/fundamentry/grammar/commit/be3a2ac))
- describe a text edit by the code points it replaces ([f047b62](https://github.com/fundamentry/grammar/commit/f047b62))
- apply text edits to a document and read it again ([56d8e12](https://github.com/fundamentry/grammar/commit/56d8e12))
- apply several text edits to a document at once ([e9c20bf](https://github.com/fundamentry/grammar/commit/e9c20bf))
- tell whether a document has read its current text ([7597c74](https://github.com/fundamentry/grammar/commit/7597c74))
- find where each node of a tree lies in its text ([0088f18](https://github.com/fundamentry/grammar/commit/0088f18))
- update a document through batches of updates to its tree ([9a83249](https://github.com/fundamentry/grammar/commit/9a83249))
- report an update that reads back differently ([83377c9](https://github.com/fundamentry/grammar/commit/83377c9))
- replace the text of nodes a document's tree picks ([c1ec04a](https://github.com/fundamentry/grammar/commit/c1ec04a))
- report replaced text that reads back as another rule ([ac874f4](https://github.com/fundamentry/grammar/commit/ac874f4))
- expose why a write was refused or read back differently ([f90e74c](https://github.com/fundamentry/grammar/commit/f90e74c))
- read text into a sentence that only ever holds valid text ([7cfa6a9](https://github.com/fundamentry/grammar/commit/7cfa6a9))
- write to a sentence and fail instead of keeping invalid text ([20ffb62](https://github.com/fundamentry/grammar/commit/20ffb62))
- name a union of rules and select it like a single rule ([4965991](https://github.com/fundamentry/grammar/commit/4965991))
- navigate and write a selection made from any rule ([7eaa47d](https://github.com/fundamentry/grammar/commit/7eaa47d))
- switch an alternative to set a place, keeping named parts ([d7001a6](https://github.com/fundamentry/grammar/commit/d7001a6))
- switch an alternative to remove a place, keeping named parts ([c801574](https://github.com/fundamentry/grammar/commit/c801574))
- report a kept part that cannot survive as a displacement ([6e65e7e](https://github.com/fundamentry/grammar/commit/6e65e7e))
- let a document's updates fail with errors of the caller's choosing ([8b879a4](https://github.com/fundamentry/grammar/commit/8b879a4))
- type a selection narrowed through any rule by the rule it narrows to ([a2e26d2](https://github.com/fundamentry/grammar/commit/a2e26d2))
- let a selection that keeps parts read and narrow like any selection ([4c4c264](https://github.com/fundamentry/grammar/commit/4c4c264))

### 🩹 Fixes

- report a lone surrogate instead of throwing ([7a6fe32](https://github.com/fundamentry/grammar/commit/7a6fe32))
- stop placing a refused update's mismatch in the document's text ([1066242](https://github.com/fundamentry/grammar/commit/1066242))
- refuse to remove a part its grammar requires ([e8b2283](https://github.com/fundamentry/grammar/commit/e8b2283))
- step into a nonterminal only through its own rule ([56b6b20](https://github.com/fundamentry/grammar/commit/56b6b20))
- narrow a selection further after several rules or a named rule ([912215b](https://github.com/fundamentry/grammar/commit/912215b))
- create a missing place around the value set, even without defaults ([1f400c1](https://github.com/fundamentry/grammar/commit/1f400c1))
- ⚠️  refuse to set a missing place that cannot be built ([c41a785](https://github.com/fundamentry/grammar/commit/c41a785))
- let a selection made from any rule keep parts while switching ([b7ab48c](https://github.com/fundamentry/grammar/commit/b7ab48c))
- switch an alternative to set any of several rules from text ([61852a0](https://github.com/fundamentry/grammar/commit/61852a0))

### ⚠️  Breaking Changes

- refuse to set a missing place that cannot be built  ([c41a785](https://github.com/fundamentry/grammar/commit/c41a785))
- migrate to '@fundamentry/range' 3.3.0  ([c41bb5c](https://github.com/fundamentry/grammar/commit/c41bb5c))
- find values as options  ([d4021c9](https://github.com/fundamentry/grammar/commit/d4021c9))

# 8.0.0

### 🚀 Features

- let set create a missing part even from its default text ([66e450c](https://github.com/fundamentry/grammar/commit/66e450c))
- let a selection return the only node every tree holds ([130dede](https://github.com/fundamentry/grammar/commit/130dede))
- ⚠️  refuse a removal that would lose another part ([34964fb](https://github.com/fundamentry/grammar/commit/34964fb))
- let a repetition hold separators between its elements ([9a26787](https://github.com/fundamentry/grammar/commit/9a26787))
- let a repetition separate its elements ([49f35d9](https://github.com/fundamentry/grammar/commit/49f35d9))
- separate the elements a list gains ([16fdef7](https://github.com/fundamentry/grammar/commit/16fdef7))
- let a selection narrow to the values that pass a predicate ([e398fea](https://github.com/fundamentry/grammar/commit/e398fea))

### ⚠️  Breaking Changes

- refuse a removal that would lose another part  ([34964fb](https://github.com/fundamentry/grammar/commit/34964fb))

# 7.0.0

### 🚀 Features

- route selections to whichever of several rules a place holds ([7fa37ac](https://github.com/fundamentry/grammar/commit/7fa37ac))
- let a codec witness the nodes it can print ([c6548fc](https://github.com/fundamentry/grammar/commit/c6548fc))
- let a cache keep its entries in a store of the caller's choosing ([028cc2d](https://github.com/fundamentry/grammar/commit/028cc2d))
- create a missing place on the route a union fits ([5b731ad](https://github.com/fundamentry/grammar/commit/5b731ad))
- ⚠️  route to a rule along whichever of its exclusive routes a tree takes ([0981867](https://github.com/fundamentry/grammar/commit/0981867))
- let a focus select the nodes of a rule within each value it holds ([b35d045](https://github.com/fundamentry/grammar/commit/b35d045))
- let a selection select the nodes of a rule within each node it holds ([686522c](https://github.com/fundamentry/grammar/commit/686522c))
- let a selection select the nodes of several rules within each node it holds ([a2d2ebe](https://github.com/fundamentry/grammar/commit/a2d2ebe))
- let a union of rules select its nodes with text edits ([99a727f](https://github.com/fundamentry/grammar/commit/99a727f))

### 🔥 Performance

- create the defaults of routes only when an edit needs them ([e98551a](https://github.com/fundamentry/grammar/commit/e98551a))
- remember the routes a codec finds to each target ([cc8c316](https://github.com/fundamentry/grammar/commit/cc8c316))

### ⚠️  Breaking Changes

- route to a rule along whichever of its exclusive routes a tree takes  ([0981867](https://github.com/fundamentry/grammar/commit/0981867))

## 6.1.0

### 🚀 Features

- select the nodes of several rules at once ([6bfa216](https://github.com/fundamentry/grammar/commit/6bfa216))

# 6.0.0

### 🚀 Features

- project the values of selections through read-only views ([bfc3ff4](https://github.com/fundamentry/grammar/commit/bfc3ff4))

### 🩹 Fixes

- ⚠️  read only the parts a tree has ([45d4686](https://github.com/fundamentry/grammar/commit/45d4686))
- hand projections the value alone ([1ded011](https://github.com/fundamentry/grammar/commit/1ded011))

### ⚠️  Breaking Changes

- read only the parts a tree has  ([45d4686](https://github.com/fundamentry/grammar/commit/45d4686))

## 5.1.0

### 🚀 Features

- expose the children of tree nodes ([e6d077c](https://github.com/fundamentry/grammar/commit/e6d077c))
- walk the nodes of a tree ([2c96591](https://github.com/fundamentry/grammar/commit/2c96591))
- find the occurrences of a rule in a tree ([d33b5ee](https://github.com/fundamentry/grammar/commit/d33b5ee))
- focus on the parts of tree nodes with optics ([231db87](https://github.com/fundamentry/grammar/commit/231db87))
- edit the occurrences of a rule in a tree ([b03d115](https://github.com/fundamentry/grammar/commit/b03d115))
- reach the codecs of the parts of a codec ([ff18243](https://github.com/fundamentry/grammar/commit/ff18243))
- default codecs to the shortest text they accept ([2be23de](https://github.com/fundamentry/grammar/commit/2be23de))
- read missing parts of nodes as their defaults ([fd9eead](https://github.com/fundamentry/grammar/commit/fd9eead))
- step through selections by the grammar ([4aba734](https://github.com/fundamentry/grammar/commit/4aba734))
- set the parts of a selection from text ([e19e708](https://github.com/fundamentry/grammar/commit/e19e708))
- select the one place of a rule within another ([67da3f5](https://github.com/fundamentry/grammar/commit/67da3f5))
- iterate over focuses and selections ([37474bc](https://github.com/fundamentry/grammar/commit/37474bc))
- remove the optional parts around a selection ([fbfa842](https://github.com/fundamentry/grammar/commit/fbfa842))
- remove the elements of repetitions around a selection ([67bb3e6](https://github.com/fundamentry/grammar/commit/67bb3e6))
- select the elements of repetitions by position ([baa83d7](https://github.com/fundamentry/grammar/commit/baa83d7))
- insert elements into the repetitions of a selection ([00e4d03](https://github.com/fundamentry/grammar/commit/00e4d03))
- edit the parts of a selection as text ([91cef17](https://github.com/fundamentry/grammar/commit/91cef17))

### 🔥 Performance

- parse single-token expressions in one step ([68b3091](https://github.com/fundamentry/grammar/commit/68b3091))
- parse terminals without composing morphisms ([730a253](https://github.com/fundamentry/grammar/commit/730a253))

# 5.0.0

### 🚀 Features

- memoize parser rules per point ([d4e1746](https://github.com/fundamentry/grammar/commit/d4e1746))
- ⚠️  rebuild the public API around rules ([8ba1102](https://github.com/fundamentry/grammar/commit/8ba1102))

### ⚠️  Breaking Changes

- rebuild the public API around rules  ([8ba1102](https://github.com/fundamentry/grammar/commit/8ba1102))

# 4.0.0

### 🚀 Features

- ⚠️  remove the 'Rule' API ([87fb086](https://github.com/fundamentry/grammar/commit/87fb086))
- ⚠️  rebuild 'Codec' as a backtracking grammar ([979a7c3](https://github.com/fundamentry/grammar/commit/979a7c3))

### 🩹 Fixes

- make 'instanceof' on an 'Option' subclass check that subclass ([9ec0c14](https://github.com/fundamentry/grammar/commit/9ec0c14))

### ⚠️  Breaking Changes

- rebuild 'Codec' as a backtracking grammar  ([979a7c3](https://github.com/fundamentry/grammar/commit/979a7c3))
- remove the 'Rule' API  ([87fb086](https://github.com/fundamentry/grammar/commit/87fb086))

## 3.1.0

### 🚀 Features

- add 'Terminal' ([c99f0e6](https://github.com/fundamentry/grammar/commit/c99f0e6))

## 3.0.1

### 🩹 Fixes

- remove trailing slash in import path ([d9513e2](https://github.com/fundamentry/grammar/commit/d9513e2))
- make 'instanceof' on a 'Symbol' subclass check that subclass ([0f02587](https://github.com/fundamentry/grammar/commit/0f02587))
- make 'instanceof' on 'Sequence' and 'Repetition' subclasses check that subclass ([b8b66a0](https://github.com/fundamentry/grammar/commit/b8b66a0))

# 3.0.0

### 🚀 Features

- implement parse tree nodes ([d3bd104](https://github.com/fundamentry/grammar/commit/d3bd104))
- ⚠️  constrain 'Codec' values to parse tree nodes ([07e9c32](https://github.com/fundamentry/grammar/commit/07e9c32))
- ⚠️  make 'Symbol' a named rule over a parse tree node ([894952a](https://github.com/fundamentry/grammar/commit/894952a))
- add 'Production.literal' ([26f9956](https://github.com/fundamentry/grammar/commit/26f9956))

### ⚠️  Breaking Changes

- make 'Symbol' a named rule over a parse tree node  ([894952a](https://github.com/fundamentry/grammar/commit/894952a))
- constrain 'Codec' values to parse tree nodes  ([07e9c32](https://github.com/fundamentry/grammar/commit/07e9c32))

## 2.2.0

### 🚀 Features

- implement 'Symbol', 'Terminal', and 'Nonterminal' ([ace3a95](https://github.com/fundamentry/grammar/commit/ace3a95))
- implement 'Codec' ([d02af38](https://github.com/fundamentry/grammar/commit/d02af38))
- implement 'Production' ([91bb5a7](https://github.com/fundamentry/grammar/commit/91bb5a7))

### 🩹 Fixes

- resolve internal imports to compiled declarations for consumers ([602a6bc](https://github.com/fundamentry/grammar/commit/602a6bc))
- exclude test files from the published package ([d03bbef](https://github.com/fundamentry/grammar/commit/d03bbef))

## 2.1.0

### 🚀 Features

- implement 'Printer' ([73556db](https://github.com/fundamentry/grammar/commit/73556db))

# 2.0.0

### 🚀 Features

- ⚠️  generalise 'Lexer' and 'Parser' over arbitrary tokens ([e9555ab](https://github.com/fundamentry/grammar/commit/e9555ab))

### ⚠️  Breaking Changes

- generalise 'Lexer' and 'Parser' over arbitrary tokens  ([e9555ab](https://github.com/fundamentry/grammar/commit/e9555ab))

## 1.6.0

### 🚀 Features

- add 'default' rule modifier ([f54734f](https://github.com/fundamentry/grammar/commit/f54734f))
- add 'followedBy' rule modifier ([170cf53](https://github.com/fundamentry/grammar/commit/170cf53))
- add 'precededBy' rule modifier ([23c7289](https://github.com/fundamentry/grammar/commit/23c7289))
- add 'join' rule modifier ([6bf9845](https://github.com/fundamentry/grammar/commit/6bf9845))
- add 'reduce' rule modifier ([c2b2a0d](https://github.com/fundamentry/grammar/commit/c2b2a0d))

## 1.5.0

### 🚀 Features

- add 'or' rule modifier ([b31f71f](https://github.com/fundamentry/grammar/commit/b31f71f))

## 1.4.0

### 🚀 Features

- add 'required' rule modifier ([bf48451](https://github.com/fundamentry/grammar/commit/bf48451))

## 1.3.0

### 🚀 Features

- change input argument in 'hasDefinitionFor' method on 'DefinitionLexer' ([e76e893](https://github.com/fundamentry/grammar/commit/e76e893))

## 1.2.0

### 🚀 Features

- add 'type' attribute to 'Token.Definition' ([705117e](https://github.com/fundamentry/grammar/commit/705117e))
- add 'definitions' method on 'DefinitionLexer' ([3084d3b](https://github.com/fundamentry/grammar/commit/3084d3b))
- add 'hasDefinitionFor' method on 'DefinitionLexer' ([3c3ca20](https://github.com/fundamentry/grammar/commit/3c3ca20))

## 1.1.0

### 🚀 Features

- add 'Token.Definition' type ([6a4a1cc](https://github.com/fundamentry/grammar/commit/6a4a1cc))
- implement 'DefinitionLexer' ([4da8928](https://github.com/fundamentry/grammar/commit/4da8928))

# 1.0.0

### 🚀 Features

- initialise project ([c5e32e0](https://github.com/fundamentry/grammar/commit/c5e32e0))