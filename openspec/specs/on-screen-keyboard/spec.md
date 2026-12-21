# on-screen-keyboard Specification

## Purpose

Keeps what a person is typing in view on a phone, on screens of any size, while the on-screen keyboard is open.

## Requirements

### Requirement: Fields stay above the keyboard
On a phone the app SHALL keep the field being filled in above the on-screen keyboard on every screen, dialog and sheet that has a field.

#### Scenario: Keyboard opens
- **WHEN** the person taps a field that the keyboard would cover
- **THEN** the content moves up or scrolls until the field shows above the keyboard

#### Scenario: Pinned buttons
- **WHEN** the keyboard is open where a button is pinned at the bottom, such as "Publish" on a new meetup or "Send" in a report
- **THEN** the button stays visible above the keyboard

#### Scenario: More text than room
- **WHEN** the text in the field, such as a long note with a request, is taller than the room above the keyboard
- **THEN** it scrolls with the cursor in view, between the top of the screen and the buttons

#### Scenario: Place search
- **WHEN** something shows under "Search for a place": the places, that nothing was found, or an error
- **THEN** the field moves up to leave it room above the keyboard

#### Scenario: Keyboard closes
- **WHEN** the keyboard closes
- **THEN** the screen takes its full height again

#### Scenario: Dialog over an open keyboard
- **WHEN** the person opens a dialog while the keyboard is open on the screen under it, such as the date of a new meetup after typing its title
- **THEN** the keyboard closes, and the dialog stays where it opened

#### Scenario: Button after closing the keyboard
- **WHEN** the person closes the keyboard with the system's back button and then taps a button, in the same screen or in a dialog or card opened over it
- **THEN** the button works on the first tap

### Requirement: Cards point at their element
A card that opens next to an element, such as a message's menu, the hint behind a "?" or a hobby's level choice, SHALL open next to that element and point at it for as long as it is open.

#### Scenario: Keyboard was open
- **WHEN** the person opens such a card while the keyboard is open
- **THEN** the keyboard closes, and the card opens at the place the element has without it

#### Scenario: Element moves
- **WHEN** the element moves while the card is open, because the window changes its size or a new message moves the chat
- **THEN** the card moves with it

#### Scenario: No room next to the element
- **WHEN** the card fits neither under nor above its element, as on a very small screen
- **THEN** it stays on the screen, over the element or right beside it, without the corner that points at it

#### Scenario: Card taller than the screen
- **WHEN** the card is taller than the screen, as with very large text
- **THEN** it takes the screen's height and scrolls, so everything in it can be reached
