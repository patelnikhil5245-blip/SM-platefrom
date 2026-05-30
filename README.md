# CircleUp - CodeAlpha Project 2

CircleUp is a mini social media platform built for the Full Stack Development Task 2 requirement. It includes user registration/login, user profiles, posts, comments, likes, and follow/unfollow.

## Features

- User registration and login
- Profile cards with bio, follower count, and following count
- Create text posts
- Like and unlike posts
- Add comments to posts
- Follow and unfollow other users
- Backend JSON database with separate users, posts, likes, comments, sessions, and followers collections
- Responsive frontend using HTML, CSS, and JavaScript
- Node.js backend API

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js
- Database: JSON file storage in `database.json`

## Database Collections

The backend stores social activity in `database.json`:

- `users`: account, profile, login, and following data
- `posts`: post text, author, and creation time
- `likes`: one like record per user and post
- `comments`: comment text linked to a post and user
- `sessions`: active login sessions

## Run Locally

```bash
npm start
```

Open:

```text
http://localhost:3001
```

Demo accounts:

```text
username: aarav | password: password123
username: nisha | password: password123
username: kabir | password: password123
```

## Project Structure

```text
project2/
  public/
    index.html
    styles.css
    app.js
  database.json
  package.json
  server.js
  README.md
```

## API Routes

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET /api/feed`
- `POST /api/posts`
- `POST /api/posts/:id/like`
- `POST /api/posts/:id/comments`
- `POST /api/users/:id/follow`
