# feed Specification

## Purpose

The main screen: meetups near the person as cards to swipe, right to ask to join and left to skip, with a few quick filters, the menu and the way to the rest of the app.

## Requirements

### Requirement: Feed screen
For a person with a profile the app SHALL open on the feed: a header with the menu button and the logo, the tabs "Feed" and "Map", a row of filters, the meetup cards, and a bottom bar with "Meetups", "Create" and "Profile".

#### Scenario: Bottom bar
- **WHEN** the person taps "Meetups", "Create" or "Profile"
- **THEN** the Meetups screen, the new meetup form or their profile opens over the feed, with a back button that returns to it

#### Scenario: Map tab
- **WHEN** the person taps "Map"
- **THEN** the cards give way to "Soon you’ll see meetups near you on a map."

### Requirement: Meetups in the feed
The feed SHALL show, soonest first, up to 50 meetups within 25 km of the chosen city's center that have not started yet, have a free spot, are not cancelled, have passed review, are not the person's own, were not swiped by the person before and are not kept out by a block, as `blocking` describes.

#### Scenario: Own meetup
- **WHEN** the person created a meetup
- **THEN** it never shows in their feed

#### Scenario: Swiped before
- **WHEN** the person skipped a meetup or asked to join it, on this device or another
- **THEN** it does not show in their feed again

#### Scenario: Full or started
- **WHEN** a meetup has no free spot left, or its start time has passed
- **THEN** it is not shown the next time the feed loads

#### Scenario: Time agreed in the chat
- **WHEN** a meetup's time is to be agreed in the chat
- **THEN** it can show in the feed until the end of its day

### Requirement: The feed's city
The feed SHALL start in the person's own city, or in Tallinn when their city is not supported, and SHALL let them look at another supported city without changing their own.

#### Scenario: Own city
- **WHEN** the feed opens
- **THEN** the city chip in the filter row shows the person's city and the cards are from around it

#### Scenario: City not supported
- **WHEN** the person's city is not one of the supported cities
- **THEN** the feed shows Tallinn

#### Scenario: Another city
- **WHEN** the person taps the city chip and picks another city in the "City" dialog, which says "You can look at meetups in another city too, for example before a trip."
- **THEN** the dialog closes and the feed shows that city's meetups, while the person's own city stays as it is

#### Scenario: City changed in settings
- **WHEN** the person changes their city in settings and has not picked another city in the feed
- **THEN** the feed shows meetups around the new city

### Requirement: Date filters
"Today" and "This weekend" SHALL narrow the cards to meetups that start today, or on the coming Saturday and Sunday, in the device's time zone. Only one is on at a time, and tapping it again turns it off.

#### Scenario: Today
- **WHEN** the person taps "Today"
- **THEN** only meetups that start before the end of today show

#### Scenario: At the weekend
- **WHEN** the person taps "This weekend" on a Saturday or a Sunday
- **THEN** the meetups of that same weekend show

#### Scenario: Nothing on those days
- **WHEN** meetups are loaded but none fits the chosen days
- **THEN** the feed says "No meetups for these days yet. Try another filter." with "Create a meetup"

#### Scenario: Turning it off
- **WHEN** the person taps the chosen filter again
- **THEN** meetups of all days show again

### Requirement: Meetup card
Each card SHALL show the hobby with its picture and who the meetup is for, the title, when and where it is, how many people are going and how many spots are open, the cost, the organizer's text in quotes, and the organizer with their photo, name and their own level in the hobby, with "Details".

#### Scenario: Who it is for
- **WHEN** a card shows
- **THEN** it says "Any level", or "For beginners", "For the experienced" or "For pros" in that level's color with its dots

#### Scenario: When
- **WHEN** the meetup starts within the coming week
- **THEN** the card shows the weekday and time, and otherwise the date and time

#### Scenario: Time agreed in the chat
- **WHEN** the meetup's time is to be agreed in the chat
- **THEN** the card shows its day followed by "time agreed in the chat"

#### Scenario: People
- **WHEN** a card shows
- **THEN** it shows how many of the group's places are taken, counting the organizer and the friends they bring, and "open spots" with how many are left

#### Scenario: Cost
- **WHEN** the meetup is free, people chip in, or it is paid
- **THEN** the card says "Free", "≈" with the amount per person, or the price per person in euros

#### Scenario: No text
- **WHEN** the organizer wrote no details
- **THEN** the card has no quote

#### Scenario: Details
- **WHEN** the person taps "Details"
- **THEN** the meetup's own screen opens

### Requirement: Swiping cards
The top card SHALL be dragged right, or sent with "VIBE", to ask to join, and dragged left, or sent with "NAH", to skip. A card let go before it went far or fast enough SHALL return to its place.

#### Scenario: Skipping
- **WHEN** the person drags the card left or taps "NAH"
- **THEN** the card leaves to the left, the next one comes up and the skipped meetup does not show again

#### Scenario: Skip not saved
- **WHEN** a skip cannot be saved, for example without a connection
- **THEN** the card still leaves, and the meetup can show again the next time the feed loads

#### Scenario: Asking to join
- **WHEN** the person drags the card right or taps "VIBE"
- **THEN** the card returns to its place and the note sheet opens, as `join-requests` describes, after a warning when someone the person blocked is in the group

#### Scenario: Request sent
- **WHEN** the request goes out
- **THEN** the card leaves to the right and "Request sent", or "Request sent, {{name}} will see your note." when there is a note, shows under the cards until the next card leaves

#### Scenario: Let go too early
- **WHEN** the person lets go of a card before it went far or fast enough
- **THEN** it returns to its place and nothing is sent or skipped

#### Scenario: Last card
- **WHEN** the last card leaves
- **THEN** the feed says "No more meetups here for now. Check back later or create your own." with "Create a meetup", which opens the new meetup form

#### Scenario: Swiped on the meetup's screen
- **WHEN** the person skips or asks to join a meetup on its own screen
- **THEN** its card is no longer in the feed

### Requirement: Loading the feed
The feed SHALL show that it is loading until the meetups arrive, and SHALL offer to try again when they cannot be loaded.

#### Scenario: Loading
- **WHEN** the meetups are loading
- **THEN** a spinner shows in place of the cards

#### Scenario: Loading fails
- **WHEN** the meetups cannot be loaded
- **THEN** the feed says "Couldn't load your meetups. Check your internet connection and try again." with "Try again"

#### Scenario: Nothing nearby
- **WHEN** there are no meetups to show
- **THEN** the feed says "No more meetups here for now. Check back later or create your own." with "Create a meetup"

### Requirement: Menu
The menu button SHALL open a menu sliding in from the left with "My meetups", a light and dark theme switch and "Sign out", closed by its close button, a tap beside it, a swipe to the left, the Android back button or Escape on the web.

#### Scenario: My meetups
- **WHEN** the person taps "My meetups" in the menu
- **THEN** the menu closes and the Meetups screen opens

#### Scenario: Unread messages
- **WHEN** the chats of the person's meetups have messages they have not read
- **THEN** "My meetups" shows their number in a badge

#### Scenario: Theme and signing out
- **WHEN** the person taps the sun, the moon or "Sign out"
- **THEN** the app behaves as `appearance` and `sign-in` describe
