import React, { useState } from 'react'
import SpeechInput from './components/SpeechInput'
import Planner from './components/Planner'
import TripForm from './components/TripForm'
import MapView from './components/MapView'
import SavedTrips from './components/SavedTrips'
import Settings from './components/Settings'

export default function App() {
  const [query, setQuery] = useState('')
  const [speechText, setSpeechText] = useState('')

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="logo" />
          <h1>AI Travel Planner</h1>
        </div>
        <div className="nav">
          <button className="btn secondary">导出</button>
          <button className="btn">登录</button>
        </div>
      </header>
      <main>
        <section className="left">
          <Settings />
          <SpeechInput onSubmit={(text) => setQuery(text)} onSpeechChange={(t) => setSpeechText(t)} />
          <TripForm initialText={speechText} onGenerate={(q) => setQuery(q)} />
          <Planner query={query} />
          <SavedTrips onLoad={(t) => setQuery(t.query)} />
        </section>
        <section className="right">
          <MapView query={query} />
        </section>
      </main>
    </div>
  )
}
