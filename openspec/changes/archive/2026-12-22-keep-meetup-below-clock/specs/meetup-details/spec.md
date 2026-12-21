# meetup-details

## MODIFIED Requirements

### Requirement: Meetup screen
The meetup's screen, "Meetup", SHALL show the hobby with its picture, who the meetup is for and the organizer with their own level in the hobby, then the title, "About the meetup" with the organizer's text, when, how many people, the cost, "Meetup languages" and the place.

#### Scenario: When
- **WHEN** the screen opens
- **THEN** it shows the weekday, the date and the time, or "Time agreed in the chat" instead of the time

#### Scenario: People
- **WHEN** the screen opens
- **THEN** it shows how many of the group's places are taken and "Open spots: {{left}}", or "No spots left" when none is

#### Scenario: Cost
- **WHEN** people chip in or the meetup is paid
- **THEN** it shows "≈ {{price}} per person" with "Chip in", or "{{price}} per person" with "Paid", and only "Free" for a free meetup

#### Scenario: No text
- **WHEN** the organizer wrote no details
- **THEN** the screen has no "About the meetup" section

#### Scenario: Organizer's account deleted
- **WHEN** the organizer has deleted their account
- **THEN** "Deleted account" shows in place of their name and photo

#### Scenario: Taller than the phone
- **WHEN** the meetup doesn't fit the phone, as with a long text from the organizer or with very large text
- **THEN** what is on the screen scrolls away below the phone's status bar and never shows behind the clock, and its end stays above the phone's navigation bar
